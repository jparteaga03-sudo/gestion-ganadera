//! Parte nativa de la app: guarda todo en una base SQLite local (sin internet).
//!
//! Reglas de confiabilidad:
//! - nada se borra: los registros se anulan (anulado = 1);
//! - cada importación es una sola transacción: o entra todo o no entra nada;
//! - antes de reemplazar datos se crea un respaldo, y hay un respaldo diario automático;
//! - toda acción queda en la tabla auditoria.

use rusqlite::types::{Value as SqlValor, ValueRef};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{Manager, State};

/// Migraciones en orden. La versión aplicada se guarda en PRAGMA user_version.
const MIGRACIONES: &[&str] = &[include_str!("../migraciones/0001_inicial.sql")];

/// Tablas que se pueden llenar desde la importación, en el orden en que se insertan.
const TABLAS: &[&str] = &["importaciones", "animales", "funciones", "registros_asocebu", "toros"];

struct Estado {
    bd: Mutex<Connection>,
    dir: PathBuf,
}

fn e<T: std::fmt::Display>(x: T) -> String {
    x.to_string()
}

fn ahora_seg() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

// ---------------------------------------------------------------- base de datos

fn abrir(ruta: &Path) -> Result<Connection, String> {
    let con = Connection::open(ruta).map_err(e)?;
    con.busy_timeout(Duration::from_secs(5)).map_err(e)?;
    let _modo: String = con.query_row("PRAGMA journal_mode = WAL", [], |r| r.get(0)).map_err(e)?;
    con.pragma_update(None, "synchronous", 2).map_err(e)?; // FULL
    con.pragma_update(None, "foreign_keys", 1).map_err(e)?;
    migrar(&con)?;
    asegurar_config(&con)?;
    Ok(con)
}

fn migrar(con: &Connection) -> Result<(), String> {
    let actual: i64 = con.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(e)?;
    for (i, sql) in MIGRACIONES.iter().enumerate() {
        let n = (i + 1) as i64;
        if actual < n {
            let tx = con.unchecked_transaction().map_err(e)?;
            tx.execute_batch(sql).map_err(e)?;
            tx.pragma_update(None, "user_version", n).map_err(e)?;
            tx.commit().map_err(e)?;
        }
    }
    Ok(())
}

fn config(con: &Connection, clave: &str) -> Result<Option<String>, String> {
    con.query_row("SELECT valor FROM config WHERE clave = ?1", params![clave], |r| r.get(0))
        .optional()
        .map_err(e)
}

fn asegurar_config(con: &Connection) -> Result<(), String> {
    if config(con, "dispositivo_id")?.is_none() {
        let n = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
        let id = format!("eq-{:x}-{:x}", n, std::process::id());
        con.execute("INSERT INTO config (clave, valor) VALUES ('dispositivo_id', ?1)", params![id]).map_err(e)?;
    }
    if config(con, "cabana_id")?.is_none() {
        con.execute("INSERT INTO config (clave, valor) VALUES ('cabana_id', 'el-reino')", []).map_err(e)?;
    }
    Ok(())
}

/// Ejecuta una consulta y devuelve cada fila como objeto JSON (nombre de columna → valor).
fn filas<P: rusqlite::Params>(con: &Connection, sql: &str, p: P) -> Result<Vec<Value>, String> {
    let mut st = con.prepare(sql).map_err(e)?;
    let nombres: Vec<String> = st.column_names().into_iter().map(String::from).collect();
    let mut rows = st.query(p).map_err(e)?;
    let mut out = Vec::new();
    while let Some(r) = rows.next().map_err(e)? {
        let mut m = Map::new();
        for (i, n) in nombres.iter().enumerate() {
            let v = match r.get_ref(i).map_err(e)? {
                ValueRef::Null => Value::Null,
                ValueRef::Integer(x) => json!(x),
                ValueRef::Real(x) => json!(x),
                ValueRef::Text(t) => Value::String(String::from_utf8_lossy(t).into_owned()),
                ValueRef::Blob(_) => Value::Null,
            };
            m.insert(n.clone(), v);
        }
        out.push(Value::Object(m));
    }
    Ok(out)
}

fn a_sql(v: &Value) -> SqlValor {
    match v {
        Value::Null => SqlValor::Null,
        Value::Bool(b) => SqlValor::Integer(if *b { 1 } else { 0 }),
        Value::Number(n) => match n.as_i64() {
            Some(i) => SqlValor::Integer(i),
            None => SqlValor::Real(n.as_f64().unwrap_or(0.0)),
        },
        Value::String(s) => SqlValor::Text(s.clone()),
        otro => SqlValor::Text(otro.to_string()),
    }
}

fn nombre_valido(c: &str) -> bool {
    !c.is_empty() && c.chars().all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '_')
}

/// Inserta una fila (objeto JSON) en una tabla permitida.
fn insertar(con: &Connection, tabla: &str, fila: &Map<String, Value>) -> Result<(), String> {
    if !TABLAS.contains(&tabla) {
        return Err(format!("Tabla no permitida: {tabla}"));
    }
    let cols: Vec<&str> = fila.keys().map(|k| k.as_str()).collect();
    if cols.is_empty() || !cols.iter().all(|c| nombre_valido(c)) {
        return Err(format!("Columnas no válidas en {tabla}"));
    }
    let sql = format!(
        "INSERT INTO {tabla} ({}) VALUES ({})",
        cols.join(", "),
        vec!["?"; cols.len()].join(", ")
    );
    let vals: Vec<SqlValor> = cols.iter().map(|c| a_sql(&fila[*c])).collect();
    let mut st = con.prepare_cached(&sql).map_err(e)?;
    st.execute(rusqlite::params_from_iter(vals.iter())).map_err(e)?;
    Ok(())
}

// ---------------------------------------------------------------- respaldos

fn carpeta_respaldos(dir: &Path) -> PathBuf {
    dir.join("respaldos")
}

/// Copia completa y consistente de la base (VACUUM INTO). Nunca sobrescribe un respaldo.
fn respaldar(con: &Connection, dir: &Path, nombre: &str) -> Result<String, String> {
    let carpeta = carpeta_respaldos(dir);
    std::fs::create_dir_all(&carpeta).map_err(e)?;
    let base = nombre.trim_end_matches(".db");
    let mut ruta = carpeta.join(format!("{base}.db"));
    let mut i = 2;
    while ruta.exists() {
        ruta = carpeta.join(format!("{base}-{i}.db"));
        i += 1;
    }
    let texto = ruta.to_string_lossy().to_string();
    con.execute("VACUUM INTO ?1", params![texto]).map_err(e)?;
    Ok(texto)
}

fn listar_respaldos(dir: &Path) -> Vec<Value> {
    let mut v: Vec<(u64, Value)> = Vec::new();
    if let Ok(rd) = std::fs::read_dir(carpeta_respaldos(dir)) {
        for ent in rd.flatten() {
            let p = ent.path();
            if p.extension().and_then(|x| x.to_str()) != Some("db") {
                continue;
            }
            let Ok(md) = ent.metadata() else { continue };
            let seg = md
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            v.push((
                seg,
                json!({ "nombre": ent.file_name().to_string_lossy(), "bytes": md.len(), "modificado": seg }),
            ));
        }
    }
    v.sort_by(|a, b| b.0.cmp(&a.0));
    v.into_iter().map(|x| x.1).collect()
}

/// «2026-10-14T09:30:05» → «2026-10-14-093005» (para nombres de archivo).
fn sello(cuando: &str) -> String {
    let s: String = cuando
        .chars()
        .take(19)
        .filter_map(|c| match c {
            '0'..='9' | '-' => Some(c),
            'T' | ' ' => Some('-'),
            _ => None,
        })
        .collect();
    if s.is_empty() {
        ahora_seg().to_string()
    } else {
        s
    }
}

fn contar(con: &Connection, sql: &str) -> Result<i64, String> {
    con.query_row(sql, [], |r| r.get(0)).map_err(e)
}

// ---------------------------------------------------------------- comandos

#[tauri::command]
fn info(estado: State<'_, Estado>) -> Result<Value, String> {
    let con = estado.bd.lock().map_err(e)?;
    let activos = contar(&con, "SELECT COUNT(*) FROM animales WHERE anulado = 0 AND estado = 'Activo'")?;
    let total = contar(&con, "SELECT COUNT(*) FROM animales WHERE anulado = 0")?;
    let ultima = filas(
        &con,
        "SELECT id, fecha, archivo_inventario, archivo_asocebu, resumen, avisos, creado_en FROM importaciones \
         WHERE anulado = 0 ORDER BY creado_en DESC LIMIT 1",
        [],
    )?
    .into_iter()
    .next();
    let respaldos = listar_respaldos(&estado.dir);
    Ok(json!({
        "version": env!("CARGO_PKG_VERSION"),
        "rutaBd": estado.dir.join("ganadera.db").to_string_lossy(),
        "rutaRespaldos": carpeta_respaldos(&estado.dir).to_string_lossy(),
        "activos": activos,
        "total": total,
        "ultimaImportacion": ultima,
        "respaldos": respaldos.len(),
        "ultimoRespaldo": respaldos.first(),
        "dispositivoId": config(&con, "dispositivo_id")?,
        "cabanaId": config(&con, "cabana_id")?,
    }))
}

#[tauri::command]
fn listar(estado: State<'_, Estado>, tabla: String) -> Result<Vec<Value>, String> {
    let con = estado.bd.lock().map_err(e)?;
    let sql = match tabla.as_str() {
        "animales" => {
            "SELECT a.*, (SELECT json_group_array(f.funcion) FROM funciones f \
             WHERE f.animal_id = a.id AND f.anulado = 0 AND f.hasta IS NULL) AS funciones \
             FROM animales a WHERE a.anulado = 0 ORDER BY a.fila_excel"
        }
        "registros_asocebu" => "SELECT * FROM registros_asocebu WHERE anulado = 0 ORDER BY hoja, fila",
        "toros" => "SELECT * FROM toros WHERE anulado = 0 ORDER BY veces DESC, nombre",
        "importaciones" => "SELECT * FROM importaciones ORDER BY creado_en DESC",
        _ => return Err(format!("Tabla desconocida: {tabla}")),
    };
    filas(&con, sql, [])
}

/// Importa todo en una sola transacción. Si ya había datos, primero crea un respaldo
/// y anula (no borra) los registros de la importación anterior.
#[tauri::command]
async fn importar(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let cuando = datos.get("cuando").and_then(Value::as_str).unwrap_or("").to_string();
    let usuario = datos.get("usuario").and_then(Value::as_str).unwrap_or("").to_string();
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    let previos = contar(&con, "SELECT COUNT(*) FROM animales WHERE anulado = 0")?;
    let respaldo = if previos > 0 {
        Some(respaldar(&con, &estado.dir, &format!("antes-de-importar-{}", sello(&cuando)))?)
    } else {
        None
    };

    let tx = con.transaction().map_err(e)?;
    let mut anulados = 0usize;
    if previos > 0 {
        for t in TABLAS {
            anulados += tx
                .execute(
                    &format!("UPDATE {t} SET anulado = 1, modificado_en = ?1 WHERE anulado = 0"),
                    params![cuando],
                )
                .map_err(e)?;
        }
    }
    let mut insertados = Map::new();
    for t in TABLAS {
        let lista = datos.get(*t).and_then(Value::as_array).cloned().unwrap_or_default();
        for fila in &lista {
            let obj = fila.as_object().ok_or_else(|| format!("Fila no válida en {t}"))?;
            insertar(&tx, t, obj)?;
        }
        insertados.insert(t.to_string(), json!(lista.len()));
    }
    let id_imp = datos
        .get("importaciones")
        .and_then(Value::as_array)
        .and_then(|l| l.first())
        .and_then(|x| x.get("id"))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let detalle = json!({ "insertados": insertados, "anulados": anulados, "respaldo": respaldo }).to_string();
    tx.execute(
        "INSERT INTO auditoria (fecha, usuario, dispositivo_id, accion, tabla, registro_id, detalle) \
         VALUES (?1, ?2, ?3, 'importar', 'importaciones', ?4, ?5)",
        params![cuando, usuario, dispositivo, id_imp, detalle],
    )
    .map_err(e)?;
    tx.commit().map_err(e)?;
    Ok(json!({ "insertados": insertados, "anulados": anulados, "respaldo": respaldo }))
}

#[tauri::command]
async fn respaldo_crear(estado: State<'_, Estado>, nombre: String) -> Result<String, String> {
    let limpio: String = nombre
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(80)
        .collect();
    if limpio.is_empty() {
        return Err("Nombre de respaldo no válido".into());
    }
    let con = estado.bd.lock().map_err(e)?;
    let ruta = respaldar(&con, &estado.dir, &limpio)?;
    con.execute(
        "INSERT INTO auditoria (fecha, accion, detalle) VALUES (?1, 'respaldo', ?2)",
        params![ahora_seg().to_string(), ruta],
    )
    .map_err(e)?;
    Ok(ruta)
}

/// Respaldo automático del día (uno por día, solo si hay animales). `fecha` = aaaa-mm-dd local.
#[tauri::command]
async fn respaldo_diario(estado: State<'_, Estado>, fecha: String) -> Result<Option<String>, String> {
    let ok = fecha.len() == 10
        && fecha.chars().enumerate().all(|(i, c)| if i == 4 || i == 7 { c == '-' } else { c.is_ascii_digit() });
    if !ok {
        return Err("Fecha no válida".into());
    }
    let con = estado.bd.lock().map_err(e)?;
    if contar(&con, "SELECT COUNT(*) FROM animales WHERE anulado = 0")? == 0 {
        return Ok(None);
    }
    let prefijo = format!("diario-{fecha}");
    let ya = listar_respaldos(&estado.dir)
        .iter()
        .any(|r| r.get("nombre").and_then(Value::as_str).map(|n| n.starts_with(&prefijo)).unwrap_or(false));
    if ya {
        return Ok(None);
    }
    Ok(Some(respaldar(&con, &estado.dir, &prefijo)?))
}

#[tauri::command]
fn respaldos_listar(estado: State<'_, Estado>) -> Vec<Value> {
    listar_respaldos(&estado.dir)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let con = abrir(&dir.join("ganadera.db")).map_err(std::io::Error::other)?;
            app.manage(Estado { bd: Mutex::new(con), dir });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            info,
            listar,
            importar,
            respaldo_crear,
            respaldo_diario,
            respaldos_listar
        ])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar la aplicación");
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn base_en_memoria() -> Connection {
        let con = Connection::open_in_memory().unwrap();
        migrar(&con).unwrap();
        asegurar_config(&con).unwrap();
        con
    }

    #[test]
    fn migra_y_configura() {
        let con = base_en_memoria();
        let v: i64 = con.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
        assert_eq!(v, MIGRACIONES.len() as i64);
        assert!(config(&con, "dispositivo_id").unwrap().is_some());
        assert_eq!(config(&con, "cabana_id").unwrap().as_deref(), Some("el-reino"));
    }

    #[test]
    fn inserta_y_lista() {
        let con = base_en_memoria();
        let fila = json!({
            "id": "a1", "cabana_id": "el-reino", "identificacion": "chip 982000000000001", "estado": "Activo",
            "mocho": true, "fila_excel": 3, "creado_en": "2026-10-14T09:00:00"
        });
        insertar(&con, "animales", fila.as_object().unwrap()).unwrap();
        let l = filas(&con, "SELECT id, mocho, fila_excel FROM animales", []).unwrap();
        assert_eq!(l[0]["id"], "a1");
        assert_eq!(l[0]["mocho"], 1);
        assert_eq!(l[0]["fila_excel"], 3);
    }

    #[test]
    fn rechaza_tablas_y_columnas_raras() {
        let con = base_en_memoria();
        let fila = json!({ "id; DROP TABLE animales": "x" });
        assert!(insertar(&con, "animales", fila.as_object().unwrap()).is_err());
        assert!(insertar(&con, "auditoria", json!({"accion": "x"}).as_object().unwrap()).is_err());
    }

    #[test]
    fn sello_para_archivos() {
        assert_eq!(sello("2026-10-14T09:30:05"), "2026-10-14-093005");
        assert_eq!(sello("2026-10-14T09:30:05.123Z"), "2026-10-14-093005");
    }
}

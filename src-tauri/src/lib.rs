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
const MIGRACIONES: &[&str] = &[
    include_str!("../migraciones/0001_inicial.sql"),
    include_str!("../migraciones/0002_campos_y_planilla.sql"),
    include_str!("../migraciones/0003_historial_reproductivo.sql"),
    include_str!("../migraciones/0004_datos_de_eventos.sql"),
    include_str!("../migraciones/0005_sanidad.sql"),
    include_str!("../migraciones/0006_trabajos.sql"),
    include_str!("../migraciones/0007_bajas.sql"),
    include_str!("../migraciones/0008_jornadas.sql"),
    include_str!("../migraciones/0009_alertas_silenciadas.sql"),
    include_str!("../migraciones/0010_bajas_destino.sql"),
    include_str!("../migraciones/0011_campanas.sql"),
    include_str!("../migraciones/0012_asocebu.sql"),
    include_str!("../migraciones/0013_nacimientos.sql"),
    include_str!("../migraciones/0014_recordatorios.sql"),
    include_str!("../migraciones/0015_tipo_de_trabajo.sql"),
    include_str!("../migraciones/0016_planes_pesaje.sql"),
    include_str!("../migraciones/0019_vacunas_obligatorias.sql"),
    include_str!("../migraciones/0020_partos_categoria.sql"),
    include_str!("../migraciones/0021_alertas_manga.sql"),
    include_str!("../migraciones/0022_carimbo.sql"),
    include_str!("../migraciones/0024_nombre_animal.sql"),
    include_str!("../migraciones/0025_semen_campana.sql"),
    include_str!("../migraciones/0026_toros_editables.sql"),
    include_str!("../migraciones/0027_proporcion_toro.sql"),
];

/// Columnas de un toro del catálogo que se pueden cambiar desde la app (v0.9.27).
const EDITABLES_TORO: &[&str] = &["nombre", "rgd", "raza", "tipo", "nota", "escrito_como", "quitado", "proporcion"];

/// Columnas de un animal que se pueden cambiar desde la planilla.
const EDITABLES: &[&str] = &[
    "identificacion", "eid", "eid4", "lomo", "ternero", "rgn", "rgd", "registro_la", "arete_a", "raza", "mocho",
    "grado", "sexo", "categoria", "lote", "estado", "tipo_registro", "num_registro", "madre", "madre_eid", "madre_lid",
    "donante", "padre", "estado_repro", "fecha_servicio", "parto_probable", "nacimiento", "nota", "baja",
    "baja_fecha", "baja_fecha_aprox", "baja_causa", "baja_destino", "baja_comprador", "baja_peso", "baja_precio",
    "peso_nacimiento", "separado_madre", "procedencia", "marca", "fecha_ingreso", "carimbo", "nombre",
];

/// Tablas que se pueden llenar desde la importación, en el orden en que se insertan. Una importación nueva anula lo
/// que tenían (los eventos sanitarios también: son de los animales de esa importación y se vuelven a pasar).
const TABLAS: &[&str] = &[
    "importaciones", "animales", "funciones", "registros_asocebu", "toros", "eventos_repro", "eventos_sanidad", "eventos_trabajo",
];

/// Otras tablas que se llenan desde la app y que una importación no anula.
const OTRAS_TABLAS: &[&str] = &[
    "productos_sanitarios", "jornadas", "pasadas", "alertas_silenciadas", "campanas", "campana_animales", "asocebu_documentos", "asocebu_estados", "embriones_fiv",
    "asocebu_plantillas", "partos", "recordatorios", "planes_pesaje", "plan_animales", "vacunas_obligatorias", "alertas_manga",
];

/// Tablas de ASOCEBÚ que se llenan desde su pantalla (guardar_asocebu).
const TABLAS_ASOCEBU: &[&str] = &["asocebu_documentos", "asocebu_estados", "embriones_fiv", "asocebu_plantillas"];

/// Lo que carga la manga (origen «Manga …») sobrevive a una importación nueva: se vuelve a enlazar con el animal nuevo.
const ORIGEN_MANGA: &str = "Manga";

/// Datos de una jornada que se pueden cambiar después de crearla.
const EDITABLES_JORNADA: &[&str] = &["nombre", "tipo", "fecha", "actividades", "alcance", "nota", "estado", "cerrada_en", "campana_id"];

/// Datos de una campaña que se pueden cambiar después de crearla.
const EDITABLES_CAMPANA: &[&str] = &["nombre", "tipo", "desde", "hasta", "nota", "seleccion", "tropas", "estado", "cerrada_en", "plan"];

/// Datos de un plan de pesaje que se pueden cambiar después de crearlo.
const EDITABLES_PLAN: &[&str] = &["nombre", "frecuencia", "desde", "hasta", "peso", "cc", "nota", "seleccion", "estado"];

/// Datos de un producto sanitario que se pueden cambiar en SANIDAD › Productos.
const EDITABLES_PRODUCTO: &[&str] = &["nombre", "tipo", "laboratorio", "dosis", "retiro_leche", "retiro_carne", "nota"];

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
    // Una actualización puede cambiar datos (por ejemplo, completar el RGD): antes, un respaldo de lo que había.
    let actual: i64 = con.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(e)?;
    if actual > 0 && actual < MIGRACIONES.len() as i64 && hay_animales(&con)? {
        if let Some(dir) = ruta.parent() {
            respaldar(&con, dir, &format!("antes-de-actualizar-a-la-base-{}", MIGRACIONES.len()))?;
        }
    }
    migrar(&con)?;
    asegurar_config(&con)?;
    Ok(con)
}

fn hay_animales(con: &Connection) -> Result<bool, String> {
    let tabla: i64 = con
        .query_row("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'animales'", [], |r| r.get(0))
        .map_err(e)?;
    Ok(tabla > 0 && contar(con, "SELECT COUNT(*) FROM animales WHERE anulado = 0")? > 0)
}

fn migrar(con: &Connection) -> Result<(), String> {
    migrar_hasta(con, MIGRACIONES.len())
}

fn migrar_hasta(con: &Connection, hasta: usize) -> Result<(), String> {
    let actual: i64 = con.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(e)?;
    for (i, sql) in MIGRACIONES.iter().enumerate().take(hasta) {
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
    if !TABLAS.contains(&tabla) && !OTRAS_TABLAS.contains(&tabla) {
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
        "preferenciasSanidad": config(&con, "sanidad_pasar")?,
        "preferenciasPesos": config(&con, "pesos_pasar")?,
        "lecheQuitados": config(&con, "leche_quitados")?,
        "cruzasRaza": config(&con, "cruzas_raza")?,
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
        "eventos_repro" => "SELECT * FROM eventos_repro WHERE anulado = 0 ORDER BY animal_id, fecha",
        "productos_sanitarios" => "SELECT * FROM productos_sanitarios WHERE anulado = 0 ORDER BY tipo, nombre",
        "eventos_sanidad" => "SELECT * FROM eventos_sanidad WHERE anulado = 0 ORDER BY animal_id, fecha",
        "eventos_trabajo" => "SELECT * FROM eventos_trabajo WHERE anulado = 0 ORDER BY animal_id, fecha",
        "jornadas" => "SELECT * FROM jornadas WHERE anulado = 0 ORDER BY fecha DESC, creado_en DESC",
        "pasadas" => "SELECT * FROM pasadas WHERE anulado = 0 ORDER BY jornada_id, orden",
        "alertas_silenciadas" => "SELECT * FROM alertas_silenciadas WHERE anulado = 0 ORDER BY animal_id",
        "campanas" => "SELECT * FROM campanas WHERE anulado = 0 ORDER BY desde DESC, creado_en DESC",
        "campana_animales" => "SELECT * FROM campana_animales WHERE anulado = 0 ORDER BY campana_id",
        "partos" => "SELECT * FROM partos WHERE anulado = 0 ORDER BY fecha DESC, creado_en DESC",
        "asocebu_documentos" => "SELECT * FROM asocebu_documentos WHERE anulado = 0 ORDER BY tipo, metodo, raza, numero",
        "asocebu_estados" => "SELECT * FROM asocebu_estados WHERE anulado = 0 ORDER BY animal_id, etapa, creado_en",
        "embriones_fiv" => "SELECT * FROM embriones_fiv WHERE anulado = 0 ORDER BY fecha_opu DESC, creado_en DESC",
        "asocebu_plantillas" => "SELECT * FROM asocebu_plantillas WHERE anulado = 0 ORDER BY clave",
        "recordatorios" => "SELECT * FROM recordatorios WHERE anulado = 0 ORDER BY fecha",
        "planes_pesaje" => "SELECT * FROM planes_pesaje WHERE anulado = 0 ORDER BY desde DESC, creado_en DESC",
        "plan_animales" => "SELECT * FROM plan_animales WHERE anulado = 0 ORDER BY plan_id",
        "vacunas_obligatorias" => "SELECT * FROM vacunas_obligatorias WHERE anulado = 0 ORDER BY creado_en, vacuna",
        "alertas_manga" => "SELECT * FROM alertas_manga WHERE anulado = 0 ORDER BY creado_en",
        // v0.9.22 ASISTENCIAS: los cambios de tropa guardados en la auditoría (solo lectura)
        "auditoria_lotes" => SQL_AUDITORIA_LOTES,
        "auditoria_repro" => SQL_AUDITORIA_REPRO,
        _ => return Err(format!("Tabla desconocida: {tabla}")),
    };
    filas(&con, sql, [])
}

/// Ediciones de ANIMALES que cambiaron la tropa (el detalle trae «lote» antes y después).
const SQL_AUDITORIA_LOTES: &str = "SELECT id, fecha, usuario, registro_id, detalle FROM auditoria \
     WHERE accion = 'editar' AND tabla = 'animales' AND detalle LIKE '%\"lote\"%' ORDER BY id";

/// Ediciones de ANIMALES que cambiaron el estado reproductivo (23/11/2026: desde cuándo dice lo que dice la ficha).
const SQL_AUDITORIA_REPRO: &str = "SELECT id, fecha, usuario, registro_id, detalle FROM auditoria \
     WHERE accion = 'editar' AND tabla = 'animales' AND detalle LIKE '%\"estado_repro\"%' ORDER BY id";

/// Importa todo en una sola transacción. Si ya había datos, primero crea un respaldo
/// y anula (no borra) los registros de la importación anterior.
#[tauri::command]
async fn importar(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let cuando = datos.get("cuando").and_then(Value::as_str).unwrap_or("").to_string();
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    let previos = contar(&con, "SELECT COUNT(*) FROM animales WHERE anulado = 0")?;
    let respaldo = if previos > 0 {
        Some(respaldar(&con, &estado.dir, &format!("antes-de-importar-{}", sello(&cuando)))?)
    } else {
        None
    };
    aplicar_importacion(&mut con, &datos, &dispositivo, respaldo)
}

fn aplicar_importacion(con: &mut Connection, datos: &Value, dispositivo: &str, respaldo: Option<String>) -> Result<Value, String> {
    let cuando = datos.get("cuando").and_then(Value::as_str).unwrap_or("").to_string();
    let usuario = datos.get("usuario").and_then(Value::as_str).unwrap_or("").to_string();
    let previos = contar(con, "SELECT COUNT(*) FROM animales WHERE anulado = 0")?;
    let tx = con.transaction().map_err(e)?;
    let mut anulados = 0usize;
    if previos > 0 {
        for t in TABLAS {
            // lo que cargó la manga no se anula: más abajo se vuelve a enlazar con el animal nuevo
            let sql = if *t == "toros" {
                // los toros agregados en la app (manga, FIV, a mano) no vienen del Excel: no se anulan
                format!("UPDATE {t} SET anulado = 1, modificado_en = ?1 WHERE anulado = 0 AND importacion_id IS NOT NULL")
            } else if *t == "eventos_trabajo" || *t == "eventos_sanidad" {
                format!("UPDATE {t} SET anulado = 1, modificado_en = ?1 WHERE anulado = 0 AND COALESCE(origen, '') NOT LIKE '{ORIGEN_MANGA}%'")
            } else {
                format!("UPDATE {t} SET anulado = 1, modificado_en = ?1 WHERE anulado = 0")
            };
            anulados += tx.execute(&sql, params![cuando]).map_err(e)?;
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
    // lo de la manga sigue al animal: mismo chip, lomo, N.º de ternero o registro en el Excel nuevo (`reenlaces`,
    // calculados por la interfaz); lo que queda sin animal se anula y se informa
    let mut reenlazados = 0usize;
    for r in lista_de(datos, "reenlaces") {
        let antes = r.get("antes").and_then(Value::as_str).unwrap_or("");
        let despues = r.get("despues").and_then(Value::as_str).unwrap_or("");
        if antes.is_empty() || despues.is_empty() {
            continue;
        }
        for t in ["eventos_trabajo", "eventos_sanidad"] {
            reenlazados += tx
                .execute(
                    &format!("UPDATE {t} SET animal_id = ?2 WHERE animal_id = ?1 AND anulado = 0 AND COALESCE(origen, '') LIKE '{ORIGEN_MANGA}%'"),
                    params![antes, despues],
                )
                .map_err(e)?;
        }
        tx.execute("UPDATE pasadas SET animal_id = ?2 WHERE animal_id = ?1 AND anulado = 0", params![antes, despues])
            .map_err(e)?;
        tx.execute("UPDATE alertas_silenciadas SET animal_id = ?2 WHERE animal_id = ?1 AND anulado = 0", params![antes, despues])
            .map_err(e)?;
        tx.execute("UPDATE campana_animales SET animal_id = ?2 WHERE animal_id = ?1 AND anulado = 0", params![antes, despues])
            .map_err(e)?;
        tx.execute("UPDATE plan_animales SET animal_id = ?2 WHERE animal_id = ?1 AND anulado = 0", params![antes, despues])
            .map_err(e)?;
        tx.execute("UPDATE alertas_manga SET animal_id = ?2 WHERE animal_id = ?1 AND anulado = 0", params![antes, despues])
            .map_err(e)?;
        tx.execute("UPDATE partos SET madre_id = ?2 WHERE madre_id = ?1 AND anulado = 0", params![antes, despues])
            .map_err(e)?;
        tx.execute("UPDATE asocebu_estados SET animal_id = ?2 WHERE animal_id = ?1 AND anulado = 0", params![antes, despues])
            .map_err(e)?;
        tx.execute("UPDATE embriones_fiv SET donante_id = ?2 WHERE donante_id = ?1 AND anulado = 0", params![antes, despues])
            .map_err(e)?;
    }
    let mut sin_animal = 0usize;
    for t in ["eventos_trabajo", "eventos_sanidad", "pasadas", "alertas_silenciadas", "campana_animales", "asocebu_estados", "plan_animales", "alertas_manga"] {
        sin_animal += tx
            .execute(
                &format!(
                    "UPDATE {t} SET anulado = 1, modificado_en = ?1 WHERE anulado = 0 \
                     AND animal_id IN (SELECT id FROM animales WHERE anulado = 1) \
                     AND animal_id NOT IN (SELECT id FROM animales WHERE anulado = 0)"
                ),
                params![cuando],
            )
            .map_err(e)?;
    }
    sin_animal += tx
        .execute(
            "UPDATE partos SET anulado = 1, modificado_en = ?1 WHERE anulado = 0 \
             AND madre_id IN (SELECT id FROM animales WHERE anulado = 1) \
             AND madre_id NOT IN (SELECT id FROM animales WHERE anulado = 0)",
            params![cuando],
        )
        .map_err(e)?;
    // lo que se cambió en la app de cada toro (nombre, raza, tipo, nota, otros nombres, quitado) se conserva: se toma
    // del toro anterior con la misma clave (el de la importación anterior o el agregado en la app, el más reciente)
    tx.execute(
        "UPDATE toros SET (nombre, raza, tipo, nota, escrito_como, quitado, origen, proporcion) = (\
           SELECT t2.nombre, t2.raza, t2.tipo, t2.nota, t2.escrito_como, t2.quitado, COALESCE(toros.origen, t2.origen), t2.proporcion FROM toros t2 \
           WHERE t2.clave = toros.clave AND t2.id <> toros.id AND (t2.anulado = 1 OR t2.importacion_id IS NULL) \
           ORDER BY COALESCE(t2.modificado_en, t2.creado_en) DESC LIMIT 1) \
         WHERE anulado = 0 AND importacion_id IS NOT NULL AND EXISTS (SELECT 1 FROM toros t2 WHERE t2.clave = toros.clave \
           AND t2.id <> toros.id AND (t2.anulado = 1 OR t2.importacion_id IS NULL))",
        [],
    )
    .map_err(e)?;
    // el RGD de cada toro se anota en la app: una importación nueva lo conserva (también el de un toro agregado en la app)
    tx.execute(
        "UPDATE toros SET rgd = (SELECT t2.rgd FROM toros t2 WHERE t2.clave = toros.clave AND t2.id <> toros.id \
           AND (t2.anulado = 1 OR t2.importacion_id IS NULL) AND COALESCE(t2.rgd, '') <> '' \
           ORDER BY COALESCE(t2.modificado_en, t2.creado_en) DESC LIMIT 1) \
         WHERE anulado = 0 AND importacion_id IS NOT NULL AND COALESCE(rgd, '') = ''",
        [],
    )
    .map_err(e)?;
    // un toro agregado en la app que ahora también viene del Excel queda uno solo (el del Excel, con lo de la app)
    tx.execute(
        "UPDATE toros SET anulado = 1, modificado_en = ?1 WHERE anulado = 0 AND importacion_id IS NULL \
           AND clave IN (SELECT clave FROM toros WHERE anulado = 0 AND importacion_id IS NOT NULL)",
        params![cuando],
    )
    .map_err(e)?;
    let id_imp = datos
        .get("importaciones")
        .and_then(Value::as_array)
        .and_then(|l| l.first())
        .and_then(|x| x.get("id"))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let detalle = json!({ "insertados": insertados, "anulados": anulados, "respaldo": respaldo, "mangaReenlazados": reenlazados, "mangaSinAnimal": sin_animal }).to_string();
    tx.execute(
        "INSERT INTO auditoria (fecha, usuario, dispositivo_id, accion, tabla, registro_id, detalle) \
         VALUES (?1, ?2, ?3, 'importar', 'importaciones', ?4, ?5)",
        params![cuando, usuario, dispositivo, id_imp, detalle],
    )
    .map_err(e)?;
    tx.commit().map_err(e)?;
    Ok(json!({ "insertados": insertados, "anulados": anulados, "respaldo": respaldo, "mangaReenlazados": reenlazados, "mangaSinAnimal": sin_animal }))
}

fn texto_de(datos: &Value, clave: &str) -> String {
    datos.get(clave).and_then(Value::as_str).unwrap_or("").to_string()
}

fn lista_de<'a>(datos: &'a Value, clave: &str) -> &'a [Value] {
    datos.get(clave).and_then(Value::as_array).map(|v| v.as_slice()).unwrap_or(&[])
}

struct Quien<'a> {
    cuando: &'a str,
    usuario: &'a str,
    dispositivo: &'a str,
}

fn auditar(con: &Connection, q: &Quien, accion: &str, tabla: &str, id: &str, detalle: &Value) -> Result<(), String> {
    con.execute(
        "INSERT INTO auditoria (fecha, usuario, dispositivo_id, accion, tabla, registro_id, detalle) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![q.cuando, q.usuario, q.dispositivo, accion, tabla, id, detalle.to_string()],
    )
    .map_err(e)?;
    Ok(())
}

/// Aplica en una sola transacción lo que se cambió en la planilla: animales nuevos, cambios de campos,
/// funciones que empiezan o terminan y animales anulados. Cada cosa queda en la auditoría con el valor anterior.
fn aplicar_cambios(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let hoy = texto_de(datos, "hoy");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;

    let mut nuevos = 0usize;
    for fila in lista_de(datos, "nuevos") {
        let obj = fila.as_object().ok_or("Animal nuevo no válido")?;
        insertar(&tx, "animales", obj)?;
        let id = obj.get("id").and_then(Value::as_str).unwrap_or("");
        auditar(&tx, &q, "crear", "animales", id, fila)?;
        nuevos += 1;
    }

    let mut cambiados = 0usize;
    for c in lista_de(datos, "cambios") {
        let id = c.get("id").and_then(Value::as_str).ok_or("Cambio sin animal")?;
        let despues = c.get("despues").and_then(Value::as_object).ok_or("Cambio sin valores")?;
        if despues.is_empty() {
            continue;
        }
        let cols: Vec<&str> = despues.keys().map(|k| k.as_str()).collect();
        if let Some(mala) = cols.iter().find(|k| !EDITABLES.contains(*k)) {
            return Err(format!("El campo {mala} no se puede cambiar"));
        }
        let sets: Vec<String> = cols.iter().map(|k| format!("{k} = ?")).collect();
        let sql = format!("UPDATE animales SET {}, modificado_en = ? WHERE id = ? AND anulado = 0", sets.join(", "));
        let mut vals: Vec<SqlValor> = cols.iter().map(|k| a_sql(&despues[*k])).collect();
        vals.push(SqlValor::Text(cuando.clone()));
        vals.push(SqlValor::Text(id.to_string()));
        let n = tx.execute(&sql, rusqlite::params_from_iter(vals.iter())).map_err(e)?;
        if n != 1 {
            return Err(format!("No se encontró el animal {id} (¿lo anularon en otro equipo?). No se guardó nada."));
        }
        auditar(&tx, &q, "editar", "animales", id, &json!({ "antes": c.get("antes"), "despues": despues }))?;
        cambiados += 1;
    }

    for f in lista_de(datos, "funcionesCerrar") {
        let animal = f.get("animal_id").and_then(Value::as_str).unwrap_or("");
        let funcion = f.get("funcion").and_then(Value::as_str).unwrap_or("");
        tx.execute(
            "UPDATE funciones SET hasta = ?1, modificado_en = ?2 \
             WHERE animal_id = ?3 AND funcion = ?4 AND hasta IS NULL AND anulado = 0",
            params![hoy, cuando, animal, funcion],
        )
        .map_err(e)?;
        auditar(&tx, &q, "quitar_funcion", "funciones", animal, f)?;
    }
    for f in lista_de(datos, "funcionesNuevas") {
        let obj = f.as_object().ok_or("Función no válida")?;
        insertar(&tx, "funciones", obj)?;
        let animal = obj.get("animal_id").and_then(Value::as_str).unwrap_or("");
        auditar(&tx, &q, "poner_funcion", "funciones", animal, f)?;
    }

    let mut anulados = 0usize;
    for id in lista_de(datos, "anular") {
        let id = id.as_str().ok_or("Animal a anular no válido")?;
        let n = tx
            .execute("UPDATE animales SET anulado = 1, modificado_en = ?1 WHERE id = ?2 AND anulado = 0", params![cuando, id])
            .map_err(e)?;
        if n == 1 {
            auditar(&tx, &q, "anular", "animales", id, &json!({}))?;
            anulados += 1;
        }
    }
    tx.commit().map_err(e)?;
    Ok(json!({ "nuevos": nuevos, "cambiados": cambiados, "anulados": anulados }))
}

/// Origen de los eventos que se reemplazan: «Excel» (historial del inventario), «Planilla de donantes»
/// (aspiraciones) o vacío (eventos sueltos que se agregan, sin anular nada).
fn origen_a_anular(datos: &Value) -> String {
    match datos.get("anular_origen") {
        Some(Value::String(x)) => x.clone(),
        _ => "Excel".to_string(),
    }
}

/// Guarda eventos reproductivos en una sola transacción. Si ya se habían pasado los del mismo origen y la misma
/// importación, los anteriores se anulan (no se borran) y se reemplazan. Con `anular_origen` vacío solo agrega.
fn aplicar_historial(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let importacion = texto_de(datos, "importacion_id");
    let origen = origen_a_anular(datos);
    let accion = match texto_de(datos, "accion") {
        a if a.is_empty() => "pasar_historial".to_string(),
        a => a,
    };
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let anulados = if origen.is_empty() {
        0
    } else {
        tx.execute(
            "UPDATE eventos_repro SET anulado = 1, modificado_en = ?1 \
             WHERE anulado = 0 AND importacion_id = ?2 AND origen LIKE ?3 || '%'",
            params![cuando, importacion, origen],
        )
        .map_err(e)?
    };
    let mut insertados = 0usize;
    for ev in lista_de(datos, "eventos") {
        let obj = ev.as_object().ok_or("Evento no válido")?;
        insertar(&tx, "eventos_repro", obj)?;
        insertados += 1;
    }
    auditar(
        &tx,
        &q,
        &accion,
        "eventos_repro",
        &importacion,
        &json!({ "insertados": insertados, "anulados": anulados, "origen": origen }),
    )?;
    tx.commit().map_err(e)?;
    Ok(json!({ "insertados": insertados, "anulados": anulados }))
}

#[tauri::command]
async fn guardar_historial(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    let cuando = texto_de(&datos, "cuando");
    // al reemplazar eventos pasados de un Excel, primero un respaldo; al agregar uno suelto basta la auditoría
    let respaldo = if origen_a_anular(&datos).is_empty() {
        None
    } else {
        Some(respaldar(&con, &estado.dir, &format!("antes-del-historial-{}", sello(&cuando)))?)
    };
    let mut r = aplicar_historial(&mut con, &datos, &dispositivo)?;
    r["respaldo"] = json!(respaldo);
    Ok(r)
}

/// Guarda el RGD de los toros del catálogo; cada cambio queda en la auditoría con su valor anterior.
fn aplicar_toros(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let mut cambiados = 0usize;
    for c in lista_de(datos, "cambios") {
        let id = texto_de(c, "id");
        let motivo = texto_de(c, "motivo");
        let cols: Vec<&str> = EDITABLES_TORO.iter().copied().filter(|k| c.get(*k).is_some()).collect();
        if cols.is_empty() {
            continue;
        }
        let antes = filas(&tx, &format!("SELECT {} FROM toros WHERE id = ?1 AND anulado = 0", cols.join(", ")), params![id])?
            .into_iter()
            .next()
            .ok_or_else(|| format!("No se encontró el toro {id}"))?;
        let mut sets: Vec<String> = vec![];
        let mut vals: Vec<SqlValor> = vec![];
        let mut a_antes = Map::new();
        let mut a_despues = Map::new();
        for k in &cols {
            let v = &c[*k];
            // texto vacío = sin dato (NULL), salvo el nombre, que es obligatorio
            let nuevo: Value = match v {
                Value::String(t) if t.trim().is_empty() && *k != "nombre" => Value::Null,
                Value::String(t) => Value::String(t.trim().to_string()),
                otro => otro.clone(),
            };
            if *k == "nombre" && nuevo.as_str().map(str::is_empty).unwrap_or(true) {
                return Err("El toro tiene que tener un nombre".into());
            }
            let viejo = antes.get(*k).cloned().unwrap_or(Value::Null);
            let igual = match (&viejo, &nuevo) {
                (Value::Null, Value::String(t)) | (Value::String(t), Value::Null) => t.is_empty(),
                (a, b) => a == b || a.as_i64().is_some() && a.as_i64() == b.as_i64(),
            };
            if igual {
                continue;
            }
            sets.push(format!("{k} = ?"));
            vals.push(a_sql(&nuevo));
            a_antes.insert(k.to_string(), viejo);
            a_despues.insert(k.to_string(), nuevo);
        }
        if sets.is_empty() {
            continue;
        }
        let sql = format!("UPDATE toros SET {}, modificado_en = ? WHERE id = ?", sets.join(", "));
        vals.push(SqlValor::Text(cuando.clone()));
        vals.push(SqlValor::Text(id.clone()));
        tx.execute(&sql, rusqlite::params_from_iter(vals.iter())).map_err(e)?;
        let accion = match a_despues.get("quitado").and_then(Value::as_i64) {
            Some(1) => "toro_quitado",
            Some(0) => "toro_restaurado",
            _ => "editar",
        };
        auditar(&tx, &q, accion, "toros", &id, &json!({ "antes": a_antes, "despues": a_despues, "motivo": motivo }))?;
        cambiados += 1;
    }
    // un toro que todavía no está en el catálogo (p. ej. el de una sesión FIV): se agrega con su RGD
    for n in lista_de(datos, "nuevos") {
        let f = n.as_object().ok_or("Toro nuevo sin datos")?;
        let nombre = f.get("nombre").and_then(Value::as_str).unwrap_or("").trim().to_string();
        if nombre.is_empty() {
            return Err("Escribe el nombre del toro".into());
        }
        insertar(&tx, "toros", f)?;
        let id = f.get("id").and_then(Value::as_str).unwrap_or("").to_string();
        auditar(&tx, &q, "toro_nuevo", "toros", &id, &json!({ "nombre": nombre, "rgd": f.get("rgd") }))?;
        cambiados += 1;
    }
    tx.commit().map_err(e)?;
    Ok(json!({ "cambiados": cambiados }))
}

#[tauri::command]
async fn guardar_toros(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_toros(&mut con, &datos, &dispositivo)
}

/// Guarda lo sanitario en una sola transacción. Los productos nuevos se agregan (si ya hay uno con la misma clave, los
/// eventos usan ese y no se repite). Con `anular_origen` («Excel») los eventos que ya se habían pasado de esa
/// importación se anulan (no se borran) y se reemplazan; vacío, solo agrega. También recuerda lo elegido para cada
/// columna del Excel (`preferencias`) para la próxima vez.
fn aplicar_sanidad(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let importacion = texto_de(datos, "importacion_id");
    let origen = texto_de(datos, "anular_origen");
    let accion = match texto_de(datos, "accion") {
        a if a.is_empty() => "pasar_sanidad".to_string(),
        a => a,
    };
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let anulados = if origen.is_empty() {
        0
    } else {
        tx.execute(
            "UPDATE eventos_sanidad SET anulado = 1, modificado_en = ?1 \
             WHERE anulado = 0 AND importacion_id = ?2 AND origen LIKE ?3 || '%'",
            params![cuando, importacion, origen],
        )
        .map_err(e)?
    };
    let mut usar: std::collections::HashMap<String, String> = std::collections::HashMap::new();
    let mut productos_nuevos = 0usize;
    for p in lista_de(datos, "productos") {
        let obj = p.as_object().ok_or("Producto no válido")?;
        let id = obj.get("id").and_then(Value::as_str).unwrap_or("").to_string();
        let clave = obj.get("clave").and_then(Value::as_str).unwrap_or("").to_string();
        let ya: Option<String> = tx
            .query_row("SELECT id FROM productos_sanitarios WHERE clave = ?1 AND anulado = 0", params![clave], |r| r.get(0))
            .optional()
            .map_err(e)?;
        match ya {
            Some(otro) => {
                usar.insert(id, otro);
            }
            None => {
                insertar(&tx, "productos_sanitarios", obj)?;
                auditar(&tx, &q, "crear", "productos_sanitarios", &id, p)?;
                productos_nuevos += 1;
            }
        }
    }
    let mut insertados = 0usize;
    for ev in lista_de(datos, "eventos") {
        let mut obj = ev.as_object().ok_or("Evento no válido")?.clone();
        let pid = obj.get("producto_id").and_then(Value::as_str).map(String::from);
        if let Some(otro) = pid.and_then(|x| usar.get(&x).cloned()) {
            obj.insert("producto_id".to_string(), Value::String(otro));
        }
        insertar(&tx, "eventos_sanidad", &obj)?;
        insertados += 1;
    }
    if let Some(pref) = datos.get("preferencias").and_then(Value::as_str) {
        tx.execute("INSERT OR REPLACE INTO config (clave, valor) VALUES ('sanidad_pasar', ?1)", params![pref])
            .map_err(e)?;
    }
    auditar(
        &tx,
        &q,
        &accion,
        "eventos_sanidad",
        &importacion,
        &json!({ "insertados": insertados, "anulados": anulados, "productosNuevos": productos_nuevos, "origen": origen }),
    )?;
    tx.commit().map_err(e)?;
    Ok(json!({ "insertados": insertados, "anulados": anulados, "productosNuevos": productos_nuevos }))
}

#[tauri::command]
async fn guardar_sanidad(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    let cuando = texto_de(&datos, "cuando");
    // al reemplazar lo pasado del Excel, primero un respaldo; al agregar uno suelto basta la auditoría
    let respaldo = if texto_de(&datos, "anular_origen").is_empty() {
        None
    } else {
        Some(respaldar(&con, &estado.dir, &format!("antes-de-pasar-sanidad-{}", sello(&cuando)))?)
    };
    let mut r = aplicar_sanidad(&mut con, &datos, &dispositivo)?;
    r["respaldo"] = json!(respaldo);
    Ok(r)
}

/// Guarda los datos de los trabajos (pesos, condición corporal, calificación y asistencias) en una sola transacción.
/// Con `anular_origen` («Excel») lo ya pasado de esa importación se anula (no se borra) y se reemplaza; vacío, solo
/// agrega. Recuerda lo elegido para cada columna del Excel (`preferencias`) para la próxima vez.
fn aplicar_trabajos(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let importacion = texto_de(datos, "importacion_id");
    let origen = texto_de(datos, "anular_origen");
    let accion = match texto_de(datos, "accion") {
        a if a.is_empty() => "pasar_pesos".to_string(),
        a => a,
    };
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let anulados = if origen.is_empty() {
        0
    } else {
        tx.execute(
            "UPDATE eventos_trabajo SET anulado = 1, modificado_en = ?1 \
             WHERE anulado = 0 AND importacion_id = ?2 AND origen LIKE ?3 || '%'",
            params![cuando, importacion, origen],
        )
        .map_err(e)?
    };
    // quitar animales de un control (p. ej. una Nelore que no es de lechería): se anulan, no se borran
    let motivo = texto_de(datos, "motivo");
    let mut quitados = 0usize;
    for id in lista_de(datos, "anular_ids") {
        let id = id.as_str().ok_or("Id no válido")?;
        let n = tx
            .execute(
                "UPDATE eventos_trabajo SET anulado = 1, modificado_en = ?1 WHERE id = ?2 AND anulado = 0",
                params![cuando, id],
            )
            .map_err(e)?;
        if n == 0 {
            return Err(format!("No se encontró el dato {id}"));
        }
        auditar(&tx, &q, "quitar_de_control", "eventos_trabajo", id, &json!({ "motivo": motivo }))?;
        quitados += n;
    }
    let anulados = anulados + quitados;
    let mut insertados = 0usize;
    for ev in lista_de(datos, "eventos") {
        let obj = ev.as_object().ok_or("Dato no válido")?;
        insertar(&tx, "eventos_trabajo", obj)?;
        insertados += 1;
    }
    // las vacas quitadas de un control no vuelven al pasar otra vez el Excel
    // 01/12/2026: el nombre que el dueño le da a cada cruza de razas (raza del padre × raza de la madre), con auditoría
    if let Some(c) = datos.get("cruzas_raza").and_then(Value::as_str) {
        let antes = config(&tx, "cruzas_raza")?;
        tx.execute("INSERT OR REPLACE INTO config (clave, valor) VALUES ('cruzas_raza', ?1)", params![c])
            .map_err(e)?;
        auditar(&tx, &q, "cruzas_raza", "config", "cruzas_raza", &json!({ "antes": antes, "despues": c }))?;
    }
    if let Some(q2) = datos.get("leche_quitados").and_then(Value::as_str) {
        tx.execute("INSERT OR REPLACE INTO config (clave, valor) VALUES ('leche_quitados', ?1)", params![q2])
            .map_err(e)?;
    }
    if let Some(pref) = datos.get("preferencias").and_then(Value::as_str) {
        tx.execute("INSERT OR REPLACE INTO config (clave, valor) VALUES ('pesos_pasar', ?1)", params![pref])
            .map_err(e)?;
    }
    auditar(
        &tx,
        &q,
        &accion,
        "eventos_trabajo",
        &importacion,
        &json!({ "insertados": insertados, "anulados": anulados, "origen": origen }),
    )?;
    tx.commit().map_err(e)?;
    Ok(json!({ "insertados": insertados, "anulados": anulados }))
}

#[tauri::command]
async fn guardar_trabajos(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    let cuando = texto_de(&datos, "cuando");
    let respaldo = if texto_de(&datos, "anular_origen").is_empty() {
        None
    } else {
        Some(respaldar(&con, &estado.dir, &format!("antes-de-pasar-pesos-{}", sello(&cuando)))?)
    };
    let mut r = aplicar_trabajos(&mut con, &datos, &dispositivo)?;
    r["respaldo"] = json!(respaldo);
    Ok(r)
}

/// Una jornada de trabajo: nueva, o cambios a una que existe (nombre, fecha, lo que se hace, la lista, cerrarla).
fn aplicar_jornada(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let j = datos.get("jornada").and_then(Value::as_object).ok_or("Falta la jornada")?;
    let id = j.get("id").and_then(Value::as_str).ok_or("Jornada sin id")?.to_string();
    let tx = con.transaction().map_err(e)?;
    let ya = contar(&tx, &format!("SELECT COUNT(*) FROM jornadas WHERE id = '{}'", id.replace('\'', "''")))?;
    if ya == 0 {
        insertar(&tx, "jornadas", j)?;
        auditar(&tx, &q, "jornada_nueva", "jornadas", &id, &json!({ "nombre": j.get("nombre"), "fecha": j.get("fecha") }))?;
    } else {
        let cols: Vec<&str> = j.keys().map(|k| k.as_str()).filter(|k| EDITABLES_JORNADA.contains(k)).collect();
        if cols.is_empty() {
            return Err("Nada que cambiar".into());
        }
        let antes = filas(&tx, &format!("SELECT {} FROM jornadas WHERE id = ?1", cols.join(", ")), params![id])?
            .into_iter()
            .next()
            .ok_or("No se encontró la jornada")?;
        let sets: Vec<String> = cols.iter().map(|k| format!("{k} = ?")).collect();
        let sql = format!("UPDATE jornadas SET {}, modificado_en = ? WHERE id = ?", sets.join(", "));
        let mut vals: Vec<SqlValor> = cols.iter().map(|k| a_sql(&j[*k])).collect();
        vals.push(SqlValor::Text(cuando.clone()));
        vals.push(SqlValor::Text(id.clone()));
        tx.execute(&sql, rusqlite::params_from_iter(vals.iter())).map_err(e)?;
        let despues: Map<String, Value> = cols.iter().map(|k| (k.to_string(), j[*k].clone())).collect();
        auditar(&tx, &q, "jornada_cambio", "jornadas", &id, &json!({ "antes": antes, "despues": despues }))?;
    }
    tx.commit().map_err(e)?;
    Ok(json!({ "id": id, "nueva": ya == 0 }))
}

#[tauri::command]
async fn guardar_jornada(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_jornada(&mut con, &datos, &dispositivo)
}

/// Una campaña: nueva o cambios (nombre, fechas, estado…); si trae `animales`, reemplaza la lista de sus animales
/// (los anteriores se anulan); si trae `cambios_animales`, cambia la tropa de destino o el toro de algunos.
fn aplicar_campana(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let c = datos.get("campana").and_then(Value::as_object).ok_or("Falta la campaña")?;
    let id = c.get("id").and_then(Value::as_str).ok_or("Campaña sin id")?.to_string();
    let tx = con.transaction().map_err(e)?;
    let ya = contar(&tx, &format!("SELECT COUNT(*) FROM campanas WHERE id = '{}'", id.replace('\'', "''")))?;
    if ya == 0 {
        insertar(&tx, "campanas", c)?;
        auditar(&tx, &q, "campana_nueva", "campanas", &id, &json!({ "nombre": c.get("nombre"), "desde": c.get("desde") }))?;
    } else {
        let cols: Vec<&str> = c.keys().map(|k| k.as_str()).filter(|k| EDITABLES_CAMPANA.contains(k)).collect();
        if !cols.is_empty() {
            let antes = filas(&tx, &format!("SELECT {} FROM campanas WHERE id = ?1", cols.join(", ")), params![id])?
                .into_iter()
                .next()
                .ok_or("No se encontró la campaña")?;
            let sets: Vec<String> = cols.iter().map(|k| format!("{k} = ?")).collect();
            let sql = format!("UPDATE campanas SET {}, modificado_en = ? WHERE id = ?", sets.join(", "));
            let mut vals: Vec<SqlValor> = cols.iter().map(|k| a_sql(&c[*k])).collect();
            vals.push(SqlValor::Text(cuando.clone()));
            vals.push(SqlValor::Text(id.clone()));
            tx.execute(&sql, rusqlite::params_from_iter(vals.iter())).map_err(e)?;
            let despues: Map<String, Value> = cols.iter().map(|k| (k.to_string(), c[*k].clone())).collect();
            auditar(&tx, &q, "campana_cambio", "campanas", &id, &json!({ "antes": antes, "despues": despues }))?;
        }
    }
    let mut animales = 0usize;
    if let Some(lista) = datos.get("animales").and_then(Value::as_array) {
        tx.execute(
            "UPDATE campana_animales SET anulado = 1, modificado_en = ?1 WHERE campana_id = ?2 AND anulado = 0",
            params![cuando, id],
        )
        .map_err(e)?;
        for f in lista {
            insertar(&tx, "campana_animales", f.as_object().ok_or("Animal de campaña no válido")?)?;
            animales += 1;
        }
        auditar(&tx, &q, "campana_animales", "campanas", &id, &json!({ "animales": animales }))?;
    }
    let mut cambiados = 0usize;
    for ch in lista_de(datos, "cambios_animales") {
        let mid = ch.get("id").and_then(Value::as_str).ok_or("Animal de campaña sin id")?;
        for col in ["tropa_destino", "toro", "semen"] {
            if let Some(v) = ch.get(col) {
                cambiados += tx
                    .execute(
                        &format!("UPDATE campana_animales SET {col} = ?1, modificado_en = ?2 WHERE id = ?3 AND campana_id = ?4"),
                        params![v.as_str().unwrap_or(""), cuando, mid, id],
                    )
                    .map_err(e)?;
            }
        }
    }
    if cambiados > 0 {
        auditar(&tx, &q, "campana_asignaciones", "campanas", &id, &json!({ "cambios": lista_de(datos, "cambios_animales") }))?;
    }
    tx.commit().map_err(e)?;
    Ok(json!({ "id": id, "nueva": ya == 0, "animales": animales, "cambiados": cambiados }))
}

#[tauri::command]
async fn guardar_campana(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_campana(&mut con, &datos, &dispositivo)
}

/// Un plan de pesaje: nuevo o cambios (nombre, frecuencia, fechas, qué se registra, estado); si trae `animales`,
/// reemplaza la lista de sus animales (los anteriores se anulan, no se borran).
fn aplicar_plan_pesaje(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let p = datos.get("plan").and_then(Value::as_object).ok_or("Falta el plan de pesaje")?;
    let id = p.get("id").and_then(Value::as_str).ok_or("Plan de pesaje sin id")?.to_string();
    if let Some(f) = p.get("frecuencia") {
        if f.as_i64().unwrap_or(0) < 1 {
            return Err("La frecuencia del plan debe ser de 1 día o más".into());
        }
    }
    let tx = con.transaction().map_err(e)?;
    let ya = contar(&tx, &format!("SELECT COUNT(*) FROM planes_pesaje WHERE id = '{}'", id.replace('\'', "''")))?;
    if ya == 0 {
        insertar(&tx, "planes_pesaje", p)?;
        auditar(&tx, &q, "plan_pesaje_nuevo", "planes_pesaje", &id, &json!({ "nombre": p.get("nombre"), "frecuencia": p.get("frecuencia"), "desde": p.get("desde") }))?;
    } else {
        let cols: Vec<&str> = p.keys().map(|k| k.as_str()).filter(|k| EDITABLES_PLAN.contains(k)).collect();
        if !cols.is_empty() {
            let antes = filas(&tx, &format!("SELECT {} FROM planes_pesaje WHERE id = ?1 AND anulado = 0", cols.join(", ")), params![id])?
                .into_iter()
                .next()
                .ok_or("No se encontró el plan de pesaje")?;
            let sets: Vec<String> = cols.iter().map(|k| format!("{k} = ?")).collect();
            let sql = format!("UPDATE planes_pesaje SET {}, modificado_en = ? WHERE id = ?", sets.join(", "));
            let mut vals: Vec<SqlValor> = cols.iter().map(|k| a_sql(&p[*k])).collect();
            vals.push(SqlValor::Text(cuando.clone()));
            vals.push(SqlValor::Text(id.clone()));
            tx.execute(&sql, rusqlite::params_from_iter(vals.iter())).map_err(e)?;
            let despues: Map<String, Value> = cols.iter().map(|k| (k.to_string(), p[*k].clone())).collect();
            auditar(&tx, &q, "plan_pesaje_cambio", "planes_pesaje", &id, &json!({ "antes": antes, "despues": despues }))?;
        }
    }
    let mut animales = 0usize;
    if let Some(lista) = datos.get("animales").and_then(Value::as_array) {
        tx.execute("UPDATE plan_animales SET anulado = 1, modificado_en = ?1 WHERE plan_id = ?2 AND anulado = 0", params![cuando, id])
            .map_err(e)?;
        for f in lista {
            insertar(&tx, "plan_animales", f.as_object().ok_or("Animal del plan no válido")?)?;
            animales += 1;
        }
        auditar(&tx, &q, "plan_pesaje_animales", "planes_pesaje", &id, &json!({ "animales": animales }))?;
    }
    tx.commit().map_err(e)?;
    Ok(json!({ "id": id, "nuevo": ya == 0, "animales": animales }))
}

#[tauri::command]
async fn guardar_plan_pesaje(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_plan_pesaje(&mut con, &datos, &dispositivo)
}

/// Una pasada por la manga (nueva o corregida) con lo que deja en la hoja de vida: los eventos anteriores de esa
/// pasada se anulan y entran los nuevos, todo en una transacción.
fn aplicar_pasada(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let p = datos.get("pasada").and_then(Value::as_object).ok_or("Falta la pasada")?;
    let id = p.get("id").and_then(Value::as_str).ok_or("Pasada sin id")?.to_string();
    let tx = con.transaction().map_err(e)?;
    let ya = contar(&tx, &format!("SELECT COUNT(*) FROM pasadas WHERE id = '{}'", id.replace('\'', "''")))?;
    if ya == 0 {
        insertar(&tx, "pasadas", p)?;
    } else {
        tx.execute(
            "UPDATE pasadas SET animal_id = ?2, hora = ?3, datos = ?4, modificado_en = ?5, anulado = 0 WHERE id = ?1",
            params![id, texto_de(&Value::Object(p.clone()), "animal_id"), texto_de(&Value::Object(p.clone()), "hora"), texto_de(&Value::Object(p.clone()), "datos"), cuando],
        )
        .map_err(e)?;
    }
    let anulados = tx
        .execute("UPDATE eventos_trabajo SET anulado = 1, modificado_en = ?2 WHERE anulado = 0 AND pasada_id = ?1", params![id, cuando])
        .map_err(e)?;
    let mut insertados = 0usize;
    for ev in lista_de(datos, "eventos") {
        let obj = ev.as_object().ok_or("Dato no válido")?;
        insertar(&tx, "eventos_trabajo", obj)?;
        insertados += 1;
    }
    // lo sanitario aplicado en la manga (vacuna, desparasitación…): también se reemplaza entero
    let sanidad_anulados = tx
        .execute("UPDATE eventos_sanidad SET anulado = 1, modificado_en = ?2 WHERE anulado = 0 AND pasada_id = ?1", params![id, cuando])
        .map_err(e)?;
    let mut sanidad = 0usize;
    for ev in lista_de(datos, "eventos_sanidad") {
        let mut obj = ev.as_object().ok_or("Dato sanitario no válido")?.clone();
        obj.insert("pasada_id".into(), json!(id));
        insertar(&tx, "eventos_sanidad", &obj)?;
        sanidad += 1;
    }
    auditar(
        &tx,
        &q,
        if ya == 0 { "pasada" } else { "pasada_cambio" },
        "pasadas",
        &id,
        &json!({ "eventos": insertados, "anulados": anulados, "sanidad": sanidad, "sanidad_anulados": sanidad_anulados }),
    )?;
    tx.commit().map_err(e)?;
    Ok(json!({ "id": id, "eventos": insertados, "anulados": anulados, "sanidad": sanidad, "sanidad_anulados": sanidad_anulados }))
}

#[tauri::command]
async fn guardar_pasada(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_pasada(&mut con, &datos, &dispositivo)
}

/// Anula una pasada (no se borra) y lo que había dejado en la hoja de vida.
fn aplicar_anular_pasada(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let id = texto_de(datos, "id");
    let motivo = texto_de(datos, "motivo");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let n = tx
        .execute("UPDATE pasadas SET anulado = 1, modificado_en = ?2 WHERE id = ?1 AND anulado = 0", params![id, cuando])
        .map_err(e)?;
    if n == 0 {
        return Err("No se encontró la pasada".into());
    }
    let anulados = tx
        .execute("UPDATE eventos_trabajo SET anulado = 1, modificado_en = ?2 WHERE anulado = 0 AND pasada_id = ?1", params![id, cuando])
        .map_err(e)?;
    let sanidad = tx
        .execute("UPDATE eventos_sanidad SET anulado = 1, modificado_en = ?2 WHERE anulado = 0 AND pasada_id = ?1", params![id, cuando])
        .map_err(e)?;
    auditar(&tx, &q, "pasada_anulada", "pasadas", &id, &json!({ "eventos": anulados, "sanidad": sanidad, "motivo": motivo }))?;
    tx.commit().map_err(e)?;
    Ok(json!({ "id": id, "anulados": anulados, "sanidad": sanidad }))
}

#[tauri::command]
async fn anular_pasada(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_anular_pasada(&mut con, &datos, &dispositivo)
}

/// Elimina jornadas o una campaña (v0.9.22): no se borran, se anulan con todo lo cargado en ellas (pasadas, datos de la
/// manga, lo sanitario y las alertas dejadas en esas pasadas); una campaña, también sus animales y todas sus jornadas.
fn aplicar_anular_jornadas(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let motivo = texto_de(datos, "motivo");
    let campana = texto_de(datos, "campana");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let mut ids: Vec<String> = lista_de(datos, "jornadas").iter().filter_map(|v| v.as_str().map(String::from)).collect();
    let tx = con.transaction().map_err(e)?;
    let mut miembros = 0usize;
    if !campana.is_empty() {
        let n = tx
            .execute("UPDATE campanas SET anulado = 1, modificado_en = ?2 WHERE id = ?1 AND anulado = 0", params![campana, cuando])
            .map_err(e)?;
        if n == 0 {
            return Err("No se encontró la campaña".into());
        }
        miembros = tx
            .execute("UPDATE campana_animales SET anulado = 1, modificado_en = ?2 WHERE campana_id = ?1 AND anulado = 0", params![campana, cuando])
            .map_err(e)?;
        for f in filas(&tx, "SELECT id FROM jornadas WHERE campana_id = ?1 AND anulado = 0", params![campana])? {
            if let Some(id) = f.get("id").and_then(Value::as_str) {
                ids.push(id.to_string());
            }
        }
    }
    ids.sort();
    ids.dedup();
    if ids.is_empty() && campana.is_empty() {
        return Err("Nada que eliminar".into());
    }
    let (mut jornadas, mut pasadas, mut eventos, mut sanidad, mut alertas) = (0usize, 0usize, 0usize, 0usize, 0usize);
    for id in &ids {
        let de_pasadas = "pasada_id IN (SELECT id FROM pasadas WHERE jornada_id = ?1 AND anulado = 0)";
        let ev = tx
            .execute(&format!("UPDATE eventos_trabajo SET anulado = 1, modificado_en = ?2 WHERE anulado = 0 AND {de_pasadas}"), params![id, cuando])
            .map_err(e)?;
        let sa = tx
            .execute(&format!("UPDATE eventos_sanidad SET anulado = 1, modificado_en = ?2 WHERE anulado = 0 AND {de_pasadas}"), params![id, cuando])
            .map_err(e)?;
        let al = tx
            .execute(&format!("UPDATE alertas_manga SET anulado = 1, modificado_en = ?2 WHERE anulado = 0 AND {de_pasadas}"), params![id, cuando])
            .map_err(e)?;
        let pa = tx
            .execute("UPDATE pasadas SET anulado = 1, modificado_en = ?2 WHERE jornada_id = ?1 AND anulado = 0", params![id, cuando])
            .map_err(e)?;
        let n = tx
            .execute("UPDATE jornadas SET anulado = 1, modificado_en = ?2 WHERE id = ?1 AND anulado = 0", params![id, cuando])
            .map_err(e)?;
        if n == 0 && campana.is_empty() {
            return Err("No se encontró la jornada".into());
        }
        auditar(&tx, &q, "jornada_anulada", "jornadas", id, &json!({ "pasadas": pa, "eventos": ev, "sanidad": sa, "alertas": al, "campana": campana, "motivo": motivo }))?;
        jornadas += n;
        pasadas += pa;
        eventos += ev;
        sanidad += sa;
        alertas += al;
    }
    if !campana.is_empty() {
        auditar(&tx, &q, "campana_anulada", "campanas", &campana, &json!({ "animales": miembros, "jornadas": jornadas, "motivo": motivo }))?;
    }
    tx.commit().map_err(e)?;
    Ok(json!({ "jornadas": jornadas, "pasadas": pasadas, "eventos": eventos, "sanidad": sanidad, "alertas": alertas, "campana": if campana.is_empty() { 0 } else { 1 } }))
}

#[tauri::command]
async fn anular_jornadas(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_anular_jornadas(&mut con, &datos, &dispositivo)
}

/// Desactivar una alerta que no corresponde (con motivo) o volver a activarla (anula la desactivación).
fn aplicar_alerta(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let r = if let Some(f) = datos.get("silenciar").and_then(Value::as_object) {
        insertar(&tx, "alertas_silenciadas", f)?;
        let id = f.get("id").and_then(Value::as_str).unwrap_or("").to_string();
        auditar(&tx, &q, "alerta_desactivada", "alertas_silenciadas", &id, &json!({ "animal": f.get("animal_id"), "tipo": f.get("tipo"), "motivo": f.get("motivo") }))?;
        json!({ "id": id })
    } else {
        let id = texto_de(datos, "reactivar");
        let n = tx
            .execute("UPDATE alertas_silenciadas SET anulado = 1, modificado_en = ?2 WHERE id = ?1 AND anulado = 0", params![id, cuando])
            .map_err(e)?;
        if n == 0 {
            return Err("No se encontró la alerta desactivada".into());
        }
        auditar(&tx, &q, "alerta_reactivada", "alertas_silenciadas", &id, &json!({}))?;
        json!({ "id": id })
    };
    tx.commit().map_err(e)?;
    Ok(r)
}

/// NACIMIENTOS: un parto nuevo (`parto`) o anular uno (`anular` = id, con `motivo`), con auditoría. Las crías y los
/// cambios de la madre se guardan antes con `guardar_cambios`.
fn aplicar_parto(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let r = if let Some(f) = datos.get("parto").and_then(Value::as_object) {
        insertar(&tx, "partos", f)?;
        let id = f.get("id").and_then(Value::as_str).unwrap_or("").to_string();
        auditar(&tx, &q, "parto", "partos", &id, &json!({ "madre": f.get("madre_id"), "fecha": f.get("fecha"), "tipo": f.get("tipo"), "crias": f.get("crias") }))?;
        json!({ "id": id })
    } else {
        let id = texto_de(datos, "anular");
        let n = tx
            .execute("UPDATE partos SET anulado = 1, modificado_en = ?2 WHERE id = ?1 AND anulado = 0", params![id, cuando])
            .map_err(e)?;
        if n == 0 {
            return Err("No se encontró el parto".into());
        }
        auditar(&tx, &q, "parto_anulado", "partos", &id, &json!({ "motivo": texto_de(datos, "motivo") }))?;
        json!({ "id": id })
    };
    tx.commit().map_err(e)?;
    Ok(r)
}

#[tauri::command]
async fn guardar_parto(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_parto(&mut con, &datos, &dispositivo)
}

/// Alerta para la próxima pasada: `nueva` (fila), `vista` ({ id, jornada }: ya se vio en una pasada siguiente) o
/// `quitar` (id), con auditoría.
fn aplicar_alerta_manga(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let id = if let Some(f) = datos.get("nueva").and_then(Value::as_object) {
        if f.get("texto").and_then(Value::as_str).map(str::trim).unwrap_or("").is_empty() {
            return Err("Escribe qué dice la alerta".into());
        }
        insertar(&tx, "alertas_manga", f)?;
        let id = f.get("id").and_then(Value::as_str).unwrap_or("").to_string();
        auditar(&tx, &q, "alerta_manga_nueva", "alertas_manga", &id, &json!({ "animal": f.get("animal_id"), "texto": f.get("texto") }))?;
        id
    } else if let Some(v) = datos.get("vista").and_then(Value::as_object) {
        let id = v.get("id").and_then(Value::as_str).ok_or("Alerta sin id")?.to_string();
        let jornada = v.get("jornada").and_then(Value::as_str).unwrap_or("");
        let n = tx
            .execute(
                "UPDATE alertas_manga SET vista = 1, vista_en = ?2, vista_jornada = ?3, modificado_en = ?2 WHERE id = ?1 AND anulado = 0 AND vista = 0",
                params![id, cuando, jornada],
            )
            .map_err(e)?;
        if n == 0 {
            return Err("No se encontró la alerta".into());
        }
        auditar(&tx, &q, "alerta_manga_vista", "alertas_manga", &id, &json!({ "jornada": jornada }))?;
        id
    } else {
        let id = texto_de(datos, "quitar");
        let n = tx
            .execute("UPDATE alertas_manga SET anulado = 1, modificado_en = ?2 WHERE id = ?1 AND anulado = 0", params![id, cuando])
            .map_err(e)?;
        if n == 0 {
            return Err("No se encontró la alerta".into());
        }
        auditar(&tx, &q, "alerta_manga_quitada", "alertas_manga", &id, &json!({}))?;
        id
    };
    tx.commit().map_err(e)?;
    Ok(json!({ "id": id }))
}

#[tauri::command]
async fn guardar_alerta_manga(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_alerta_manga(&mut con, &datos, &dispositivo)
}

/// Recordatorio del calendario: `nuevo` (fila), `hecho` ({ id, hecho }) o `quitar` (id), con auditoría.
fn aplicar_recordatorio(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let id = if let Some(f) = datos.get("nuevo").and_then(Value::as_object) {
        insertar(&tx, "recordatorios", f)?;
        let id = f.get("id").and_then(Value::as_str).unwrap_or("").to_string();
        auditar(&tx, &q, "recordatorio_nuevo", "recordatorios", &id, &json!({ "fecha": f.get("fecha"), "texto": f.get("texto") }))?;
        id
    } else if let Some(h) = datos.get("hecho").and_then(Value::as_object) {
        let id = h.get("id").and_then(Value::as_str).ok_or("Recordatorio sin id")?.to_string();
        let v = if h.get("hecho").and_then(Value::as_bool).unwrap_or(false) { 1 } else { 0 };
        let n = tx
            .execute("UPDATE recordatorios SET hecho = ?2, modificado_en = ?3 WHERE id = ?1 AND anulado = 0", params![id, v, cuando])
            .map_err(e)?;
        if n == 0 {
            return Err("No se encontró el recordatorio".into());
        }
        auditar(&tx, &q, "recordatorio_hecho", "recordatorios", &id, &json!({ "hecho": v }))?;
        id
    } else {
        let id = texto_de(datos, "quitar");
        let n = tx
            .execute("UPDATE recordatorios SET anulado = 1, modificado_en = ?2 WHERE id = ?1 AND anulado = 0", params![id, cuando])
            .map_err(e)?;
        if n == 0 {
            return Err("No se encontró el recordatorio".into());
        }
        auditar(&tx, &q, "recordatorio_quitado", "recordatorios", &id, &json!({}))?;
        id
    };
    tx.commit().map_err(e)?;
    Ok(json!({ "id": id }))
}

#[tauri::command]
async fn guardar_recordatorio(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_recordatorio(&mut con, &datos, &dispositivo)
}

/// Columnas de una vacuna obligatoria que se pueden cambiar.
const EDITABLES_VACUNA: &[&str] = &[
    "vacuna", "corto", "quienes", "sexo", "categorias", "raza", "sin_reglas", "palabras", "excluir", "tipo_producto", "dosis",
    "cada_dias", "refuerzo_antes_servicio", "edad_servicio_meses", "solo_en_ventana", "nota", "por_confirmar", "activa",
];

/// Vacuna obligatoria de SANIDAD: `nueva` (fila), `cambio` ({ id, …columnas }) o `quitar` (id), con auditoría.
fn aplicar_vacuna_obligatoria(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let id = if let Some(f) = datos.get("nueva").and_then(Value::as_object) {
        if f.get("vacuna").and_then(Value::as_str).map(str::trim).unwrap_or("").is_empty() {
            return Err("La vacuna necesita un nombre".into());
        }
        insertar(&tx, "vacunas_obligatorias", f)?;
        let id = f.get("id").and_then(Value::as_str).unwrap_or("").to_string();
        auditar(&tx, &q, "vacuna_obligatoria_nueva", "vacunas_obligatorias", &id, &json!({ "vacuna": f.get("vacuna") }))?;
        id
    } else if let Some(c) = datos.get("cambio").and_then(Value::as_object) {
        let id = c.get("id").and_then(Value::as_str).ok_or("Vacuna obligatoria sin id")?.to_string();
        let mut cambios = Map::new();
        for (k, v) in c {
            if k == "id" {
                continue;
            }
            if !EDITABLES_VACUNA.contains(&k.as_str()) {
                return Err(format!("No se puede cambiar {k} de una vacuna obligatoria"));
            }
            cambios.insert(k.clone(), v.clone());
        }
        if cambios.is_empty() {
            return Err("No hay cambios".into());
        }
        let sets: Vec<String> = cambios.keys().enumerate().map(|(i, k)| format!("{k} = ?{}", i + 3)).collect();
        let sql = format!("UPDATE vacunas_obligatorias SET modificado_en = ?2, {} WHERE id = ?1 AND anulado = 0", sets.join(", "));
        let mut vals: Vec<SqlValor> = vec![a_sql(&json!(id)), a_sql(&json!(cuando))];
        vals.extend(cambios.values().map(a_sql));
        let n = tx.execute(&sql, rusqlite::params_from_iter(vals.iter())).map_err(e)?;
        if n == 0 {
            return Err("No se encontró la vacuna obligatoria".into());
        }
        auditar(&tx, &q, "vacuna_obligatoria_cambio", "vacunas_obligatorias", &id, &Value::Object(cambios))?;
        id
    } else {
        let id = texto_de(datos, "quitar");
        let n = tx
            .execute("UPDATE vacunas_obligatorias SET anulado = 1, modificado_en = ?2 WHERE id = ?1 AND anulado = 0", params![id, cuando])
            .map_err(e)?;
        if n == 0 {
            return Err("No se encontró la vacuna obligatoria".into());
        }
        auditar(&tx, &q, "vacuna_obligatoria_quitada", "vacunas_obligatorias", &id, &json!({}))?;
        id
    };
    tx.commit().map_err(e)?;
    Ok(json!({ "id": id }))
}

#[tauri::command]
async fn guardar_vacuna_obligatoria(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_vacuna_obligatoria(&mut con, &datos, &dispositivo)
}

/// ASOCEBÚ: inserta filas y anula otras (por id o por origen) en las tablas de ASOCEBÚ, en una sola transacción, con
/// auditoría. Datos: { cuando, usuario, accion, insertar: { tabla: [filas] }, anular: { tabla: [ids] },
/// anular_origen: { tabla, origen } }. Una plantilla nueva reemplaza la anterior de la misma clave.
fn aplicar_asocebu(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let accion = match texto_de(datos, "accion") {
        a if a.is_empty() => "asocebu".to_string(),
        a => a,
    };
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let mut anulados = 0usize;
    if let Some(ao) = datos.get("anular_origen").and_then(Value::as_object) {
        let t = ao.get("tabla").and_then(Value::as_str).unwrap_or("");
        let origen = ao.get("origen").and_then(Value::as_str).unwrap_or("");
        if t != "asocebu_estados" || origen.is_empty() {
            return Err("No se puede anular eso".into());
        }
        anulados += tx
            .execute(&format!("UPDATE {t} SET anulado = 1, modificado_en = ?1 WHERE anulado = 0 AND COALESCE(origen, '') LIKE ?2 || '%'"), params![cuando, origen])
            .map_err(e)?;
    }
    if let Some(an) = datos.get("anular").and_then(Value::as_object) {
        for (t, ids) in an {
            if !TABLAS_ASOCEBU.contains(&t.as_str()) {
                return Err(format!("Tabla no permitida: {t}"));
            }
            for id in ids.as_array().cloned().unwrap_or_default() {
                let id = id.as_str().unwrap_or("");
                anulados += tx
                    .execute(&format!("UPDATE {t} SET anulado = 1, modificado_en = ?2 WHERE id = ?1 AND anulado = 0"), params![id, cuando])
                    .map_err(e)?;
            }
        }
    }
    let mut insertados = 0usize;
    if let Some(ins) = datos.get("insertar").and_then(Value::as_object) {
        for (t, filas_t) in ins {
            if !TABLAS_ASOCEBU.contains(&t.as_str()) {
                return Err(format!("Tabla no permitida: {t}"));
            }
            for f in filas_t.as_array().cloned().unwrap_or_default() {
                let obj = f.as_object().ok_or("Fila no válida")?;
                if t == "asocebu_plantillas" {
                    let clave = obj.get("clave").and_then(Value::as_str).unwrap_or("");
                    anulados += tx
                        .execute("UPDATE asocebu_plantillas SET anulado = 1, modificado_en = ?2 WHERE clave = ?1 AND anulado = 0", params![clave, cuando])
                        .map_err(e)?;
                }
                insertar(&tx, t, obj)?;
                insertados += 1;
            }
        }
    }
    auditar(&tx, &q, &accion, "asocebu", "", &json!({ "insertados": insertados, "anulados": anulados }))?;
    tx.commit().map_err(e)?;
    Ok(json!({ "insertados": insertados, "anulados": anulados }))
}

#[tauri::command]
async fn guardar_asocebu(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_asocebu(&mut con, &datos, &dispositivo)
}

#[tauri::command]
async fn guardar_alerta(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_alerta(&mut con, &datos, &dispositivo)
}

/// Productos sanitarios: nuevos y cambios (dosis, retiro de leche y de carne…). Cada cambio queda en la auditoría con
/// su valor anterior; solo se aceptan los campos de EDITABLES_PRODUCTO.
fn aplicar_productos(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let mut nuevos = 0usize;
    for p in lista_de(datos, "nuevos") {
        let obj = p.as_object().ok_or("Producto no válido")?;
        let clave = obj.get("clave").and_then(Value::as_str).unwrap_or("").to_string();
        let ya: i64 = tx
            .query_row("SELECT COUNT(*) FROM productos_sanitarios WHERE clave = ?1 AND anulado = 0", params![clave], |r| r.get(0))
            .map_err(e)?;
        if ya > 0 {
            return Err(format!("Ya hay un producto con la clave {clave}. No se guardó nada."));
        }
        insertar(&tx, "productos_sanitarios", obj)?;
        let id = obj.get("id").and_then(Value::as_str).unwrap_or("").to_string();
        auditar(&tx, &q, "crear", "productos_sanitarios", &id, p)?;
        nuevos += 1;
    }
    let mut cambiados = 0usize;
    for c in lista_de(datos, "cambios") {
        let id = c.get("id").and_then(Value::as_str).ok_or("Cambio sin producto")?;
        let despues = c.get("despues").and_then(Value::as_object).ok_or("Cambio sin valores")?;
        if despues.is_empty() {
            continue;
        }
        let cols: Vec<&str> = despues.keys().map(|k| k.as_str()).collect();
        if let Some(mala) = cols.iter().find(|k| !EDITABLES_PRODUCTO.contains(*k)) {
            return Err(format!("El campo {mala} no se puede cambiar"));
        }
        let antes = filas(
            &tx,
            &format!("SELECT {} FROM productos_sanitarios WHERE id = ?1 AND anulado = 0", cols.join(", ")),
            params![id],
        )?
        .into_iter()
        .next()
        .ok_or_else(|| format!("No se encontró el producto {id}. No se guardó nada."))?;
        let sets: Vec<String> = cols.iter().map(|k| format!("{k} = ?")).collect();
        let sql = format!("UPDATE productos_sanitarios SET {}, modificado_en = ? WHERE id = ? AND anulado = 0", sets.join(", "));
        let mut vals: Vec<SqlValor> = cols.iter().map(|k| a_sql(&despues[*k])).collect();
        vals.push(SqlValor::Text(cuando.clone()));
        vals.push(SqlValor::Text(id.to_string()));
        tx.execute(&sql, rusqlite::params_from_iter(vals.iter())).map_err(e)?;
        auditar(&tx, &q, "editar", "productos_sanitarios", id, &json!({ "antes": antes, "despues": despues }))?;
        cambiados += 1;
    }
    tx.commit().map_err(e)?;
    Ok(json!({ "nuevos": nuevos, "cambiados": cambiados }))
}

#[tauri::command]
async fn guardar_productos(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_productos(&mut con, &datos, &dispositivo)
}

/// «¿Cuándo volver a aplicar?» de un trabajo y un producto (si no se contestó al pasarlo o hay que corregirlo).
/// Cambia todas sus aplicaciones vigentes; la auditoría guarda lo que había.
fn aplicar_refuerzo(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let trabajo = texto_de(datos, "trabajo");
    let producto = texto_de(datos, "producto_id");
    let dias: Option<i64> = datos.get("repetir_dias").and_then(Value::as_i64);
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let tx = con.transaction().map_err(e)?;
    let antes = filas(
        &tx,
        "SELECT repetir_dias, COUNT(*) AS aplicaciones FROM eventos_sanidad \
         WHERE anulado = 0 AND trabajo = ?1 AND producto_id = ?2 GROUP BY repetir_dias",
        params![trabajo, producto],
    )?;
    let n = tx
        .execute(
            "UPDATE eventos_sanidad SET repetir_dias = ?1, modificado_en = ?2 \
             WHERE anulado = 0 AND trabajo = ?3 AND producto_id = ?4",
            params![dias, cuando, trabajo, producto],
        )
        .map_err(e)?;
    if n == 0 {
        return Err("No se encontraron aplicaciones de ese trabajo y producto. No se guardó nada.".into());
    }
    auditar(
        &tx,
        &q,
        "editar",
        "eventos_sanidad",
        &format!("{trabajo} · {producto}"),
        &json!({ "antes": antes, "despues": { "repetir_dias": dias }, "aplicaciones": n }),
    )?;
    tx.commit().map_err(e)?;
    Ok(json!({ "cambiados": n }))
}

#[tauri::command]
async fn guardar_refuerzo(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_refuerzo(&mut con, &datos, &dispositivo)
}

/// Resultados de pruebas sanitarias que se cargan después de la manga (SANIDAD › Resultados de pruebas):
/// { cuando, usuario, resultados: [{ id, resultado, nota }] }. Solo pruebas vigentes; resultado Negativo, Positivo,
/// Sospechoso o vacío (vuelve a «sin resultado»). La nota va en `motivo`. Una sola transacción, con auditoría de lo que había.
fn aplicar_resultados_pruebas(con: &mut Connection, datos: &Value, dispositivo: &str) -> Result<Value, String> {
    let cuando = texto_de(datos, "cuando");
    let usuario = texto_de(datos, "usuario");
    let q = Quien { cuando: &cuando, usuario: &usuario, dispositivo };
    let lista = datos.get("resultados").and_then(Value::as_array).ok_or("Faltan los resultados")?;
    if lista.is_empty() {
        return Err("No hay resultados para guardar".into());
    }
    let tx = con.transaction().map_err(e)?;
    let mut antes = Vec::new();
    for r in lista {
        let id = r.get("id").and_then(Value::as_str).ok_or("Resultado sin id")?;
        let res = r.get("resultado").and_then(Value::as_str).unwrap_or("");
        if !["", "Negativo", "Positivo", "Sospechoso"].contains(&res) {
            return Err(format!("Resultado no válido: {res}. Usa Negativo, Positivo o Sospechoso."));
        }
        let nota = r.get("nota").and_then(Value::as_str).unwrap_or("");
        let previo = filas(&tx, "SELECT resultado, motivo FROM eventos_sanidad WHERE id = ?1 AND anulado = 0 AND tipo = 'prueba'", params![id])?;
        if previo.is_empty() {
            return Err(format!("No se encontró la prueba {id}. No se guardó nada."));
        }
        tx.execute(
            "UPDATE eventos_sanidad SET resultado = ?2, motivo = ?3, modificado_en = ?4 WHERE id = ?1",
            params![id, if res.is_empty() { None } else { Some(res) }, nota, cuando],
        )
        .map_err(e)?;
        antes.push(json!({ "id": id, "antes": previo[0], "despues": { "resultado": res, "nota": nota } }));
    }
    auditar(&tx, &q, "resultados_pruebas", "eventos_sanidad", &format!("{} pruebas", antes.len()), &json!({ "cambios": antes }))?;
    tx.commit().map_err(e)?;
    Ok(json!({ "cambiados": antes.len() }))
}

#[tauri::command]
async fn guardar_resultados_pruebas(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_resultados_pruebas(&mut con, &datos, &dispositivo)
}

/// Nombre de archivo que Windows acepta, siempre con extensión .xlsx (solo se guardan Excel exportados).
fn nombre_seguro(nombre: &str) -> String {
    let limpio: String = nombre
        .chars()
        .map(|c| if c.is_control() || "<>:\"/\\|?*".contains(c) { '-' } else { c })
        .collect();
    let mut base = limpio.trim().trim_end_matches('.').trim().to_string();
    // solo estos tipos (v0.9.29: también el PDF de los documentos ASOCEBÚ y la imagen del resumen del hato)
    let mut ext = "xlsx";
    for x in ["xlsx", "pdf", "png"] {
        let n = base.len();
        let suf = format!(".{}", x);
        if n > suf.len() && base.is_char_boundary(n - suf.len()) && base[n - suf.len()..].eq_ignore_ascii_case(&suf) {
            base.truncate(n - suf.len());
            ext = x;
            break;
        }
    }
    let base = base.trim().trim_end_matches('.').to_string();
    format!("{}.{}", if base.is_empty() { "exportado" } else { &base }, ext)
}

/// Ruta en `dir` que no pisa un archivo existente: «nombre.xlsx», «nombre (2).xlsx», …
fn ruta_libre(dir: &Path, nombre: &str) -> PathBuf {
    let ruta = dir.join(nombre);
    if !ruta.exists() {
        return ruta;
    }
    let (base, ext) = match nombre.rfind('.') {
        Some(i) => (&nombre[..i], &nombre[i..]),
        None => (nombre, ""),
    };
    let mut i = 2;
    loop {
        let r = dir.join(format!("{base} ({i}){ext}"));
        if !r.exists() {
            return r;
        }
        i += 1;
    }
}

/// Guarda en la carpeta Descargas un Excel que arma la interfaz (por ejemplo, el de un trabajo) y devuelve la ruta.
#[tauri::command]
async fn guardar_archivo(app: tauri::AppHandle, nombre: String, datos: Vec<u8>) -> Result<String, String> {
    let dir = app.path().download_dir().map_err(e)?;
    std::fs::create_dir_all(&dir).map_err(e)?;
    let ruta = ruta_libre(&dir, &nombre_seguro(&nombre));
    std::fs::write(&ruta, &datos).map_err(e)?;
    Ok(ruta.to_string_lossy().to_string())
}

#[tauri::command]
async fn guardar_cambios(estado: State<'_, Estado>, datos: Value) -> Result<Value, String> {
    let mut con = estado.bd.lock().map_err(e)?;
    let dispositivo = config(&con, "dispositivo_id")?.unwrap_or_default();
    aplicar_cambios(&mut con, &datos, &dispositivo)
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
            guardar_parto,
            guardar_campana,
            guardar_recordatorio,
            guardar_plan_pesaje,
            guardar_vacuna_obligatoria,
            guardar_alerta_manga,
            info,
            listar,
            importar,
            guardar_cambios,
            guardar_asocebu,
            guardar_historial,
            guardar_archivo,
            guardar_toros,
            guardar_sanidad,
            guardar_resultados_pruebas,
            guardar_trabajos,
            guardar_jornada,
            guardar_pasada,
            anular_pasada,
            anular_jornadas,
            guardar_alerta,
            guardar_productos,
            guardar_refuerzo,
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

    fn animal(id: &str, raza: &str) -> Value {
        json!({ "id": id, "cabana_id": "el-reino", "identificacion": id, "estado": "Activo", "raza": raza, "creado_en": "2026-10-14" })
    }

    #[test]
    fn guarda_cambios_con_auditoria() {
        let mut con = base_en_memoria();
        insertar(&con, "animales", animal("a1", "Pendiente").as_object().unwrap()).unwrap();
        insertar(&con, "animales", animal("a2", "Nelore").as_object().unwrap()).unwrap();
        let datos = json!({
            "cuando": "2026-10-14T20:00:00", "usuario": "", "hoy": "2026-10-14",
            "nuevos": [animal("a3", "Gyr")],
            "cambios": [{ "id": "a1", "antes": { "raza": "Pendiente" }, "despues": { "raza": "Girolando", "arete_a": "9001-A", "rgn": "PRBL-45" } }],
            "funcionesNuevas": [{ "id": "f1", "cabana_id": "el-reino", "animal_id": "a1", "funcion": "Vientre", "desde": "2026-10-14", "creado_en": "2026-10-14" }],
            "funcionesCerrar": [],
            "anular": ["a2"]
        });
        let r = aplicar_cambios(&mut con, &datos, "eq").unwrap();
        assert_eq!(r["nuevos"], 1);
        assert_eq!(r["cambiados"], 1);
        assert_eq!(r["anulados"], 1);
        let l = filas(&con, "SELECT id, raza, arete_a, rgn, anulado FROM animales ORDER BY id", []).unwrap();
        assert_eq!(l[0]["raza"], "Girolando");
        assert_eq!(l[0]["arete_a"], "9001-A");
        assert_eq!(l[0]["rgn"], "PRBL-45");
        assert_eq!(l[1]["anulado"], 1, "anulado, no borrado");
        assert_eq!(l.len(), 3);
        let n = contar(&con, "SELECT COUNT(*) FROM auditoria").unwrap();
        assert_eq!(n, 4);
        let det = filas(&con, "SELECT detalle FROM auditoria WHERE accion = 'editar'", []).unwrap();
        assert!(det[0]["detalle"].as_str().unwrap().contains("Pendiente"), "guarda el valor anterior");
    }

    #[test]
    fn cambios_de_tropa_desde_la_auditoria() {
        let mut con = base_en_memoria();
        let mut a = animal("a1", "Nelore");
        a["lote"] = json!("VAQUILLAS BAJO PESO");
        insertar(&con, "animales", a.as_object().unwrap()).unwrap();
        let datos = json!({
            "cuando": "2026-10-31T12:04:00", "usuario": "", "hoy": "2026-10-31", "nuevos": [],
            "cambios": [{ "id": "a1", "antes": { "lote": "VAQUILLAS BAJO PESO" }, "despues": { "lote": "DONANTES" } }],
            "funcionesNuevas": [], "funcionesCerrar": [], "anular": []
        });
        aplicar_cambios(&mut con, &datos, "eq").unwrap();
        let datos2 = json!({
            "cuando": "2026-10-31T12:05:00", "usuario": "", "hoy": "2026-10-31", "nuevos": [],
            "cambios": [{ "id": "a1", "antes": { "raza": "Nelore" }, "despues": { "raza": "Gyr" } }],
            "funcionesNuevas": [], "funcionesCerrar": [], "anular": []
        });
        aplicar_cambios(&mut con, &datos2, "eq").unwrap();
        let l = filas(&con, SQL_AUDITORIA_LOTES, []).unwrap();
        assert_eq!(l.len(), 1, "solo el cambio de tropa");
        assert!(filas(&con, SQL_AUDITORIA_REPRO, []).unwrap().iter().all(|f| f["detalle"].as_str().unwrap_or("").contains("estado_repro")));
        assert_eq!(l[0]["registro_id"], "a1");
        assert!(l[0]["detalle"].as_str().unwrap().contains("DONANTES"));
    }

    #[test]
    fn un_error_no_deja_nada_a_medias() {
        let mut con = base_en_memoria();
        insertar(&con, "animales", animal("a1", "Pendiente").as_object().unwrap()).unwrap();
        let datos = json!({
            "cuando": "2026-10-14T20:00:00", "hoy": "2026-10-14",
            "nuevos": [animal("a9", "Gyr")],
            "cambios": [{ "id": "no-existe", "antes": {}, "despues": { "raza": "Gyr" } }]
        });
        assert!(aplicar_cambios(&mut con, &datos, "eq").is_err());
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM animales").unwrap(), 1, "el animal nuevo no quedó guardado");
        let malo = json!({ "cambios": [{ "id": "a1", "despues": { "anulado": 1 } }] });
        assert!(aplicar_cambios(&mut con, &malo, "eq").is_err(), "no se puede anular por la puerta de atrás");
    }

    fn registro(id: &str, animal: &str, reg: &str) -> Value {
        json!({ "id": id, "cabana_id": "el-reino", "animal_id": animal, "hoja": "Girolando", "fila": 2, "registro": reg, "creado_en": "2026-10-14" })
    }

    #[test]
    fn la_base_2_pasa_a_la_3_con_el_rgd_de_asocebu_y_un_respaldo() {
        let dir = std::env::temp_dir().join(format!("ganadera-prueba-{}-{}", std::process::id(), ahora_seg()));
        std::fs::create_dir_all(&dir).unwrap();
        let ruta = dir.join("ganadera.db");
        {
            let con = Connection::open(&ruta).unwrap();
            migrar_hasta(&con, 2).unwrap();
            insertar(&con, "animales", animal("a1", "Girolando").as_object().unwrap()).unwrap();
            let mut con_rgd = animal("a2", "Girolando");
            con_rgd["rgd"] = json!("PRBD-0450");
            insertar(&con, "animales", con_rgd.as_object().unwrap()).unwrap();
            insertar(&con, "registros_asocebu", registro("r1", "a1", "PRBL-0125").as_object().unwrap()).unwrap();
            insertar(&con, "registros_asocebu", registro("r2", "a2", "PRBL-0999").as_object().unwrap()).unwrap();
        }
        let con = abrir(&ruta).unwrap();
        let v: i64 = con.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
        assert_eq!(v, MIGRACIONES.len() as i64);
        let l = filas(&con, "SELECT id, rgd FROM animales ORDER BY id", []).unwrap();
        assert_eq!(l[0]["rgd"], "PRBL-0125", "el registro de ASOCEBÚ también va en el RGD");
        assert_eq!(l[1]["rgd"], "PRBD-0450", "un RGD que ya estaba no se pisa");
        let aud = filas(&con, "SELECT registro_id, detalle FROM auditoria", []).unwrap();
        assert_eq!(aud.len(), 1);
        assert_eq!(aud[0]["registro_id"], "a1");
        assert!(aud[0]["detalle"].as_str().unwrap().contains("PRBL-0125"));
        let respaldos = listar_respaldos(&dir);
        assert_eq!(respaldos.len(), 1, "respaldo antes de actualizar la base");
        assert!(respaldos[0]["nombre"].as_str().unwrap().starts_with("antes-de-actualizar"));
        drop(con);
        let _ = std::fs::remove_dir_all(&dir);
    }

    fn evento(id: &str, animal: &str, origen: &str) -> Value {
        json!({ "id": id, "cabana_id": "el-reino", "animal_id": animal, "importacion_id": "i1", "fecha": "2026-03-19",
                "tipo": "inseminacion", "titulo": "IATF · toro Carcaza", "toro": "Carcaza", "origen": origen, "creado_en": "2026-10-15" })
    }

    #[test]
    fn pasa_el_historial_y_lo_puede_volver_a_pasar() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        insertar(&con, "importaciones", json!({ "id": "i1", "cabana_id": "el-reino", "fecha": "2026-10-14", "resumen": "{}", "avisos": "[]", "encabezados": "{}", "creado_en": "2026-10-14" }).as_object().unwrap()).unwrap();
        insertar(&con, "animales", animal("a1", "Nelore").as_object().unwrap()).unwrap();
        let datos = json!({ "cuando": "2026-10-15T08:00:00", "importacion_id": "i1",
                            "eventos": [evento("e1", "a1", "Excel · IATF"), evento("e2", "a1", "Excel · IATF")] });
        let r = aplicar_historial(&mut con, &datos, "eq").unwrap();
        assert_eq!(r["insertados"], 2);
        assert_eq!(r["anulados"], 0);
        let otra = json!({ "cuando": "2026-10-15T09:00:00", "importacion_id": "i1", "eventos": [evento("e3", "a1", "Excel · IATF")] });
        let r2 = aplicar_historial(&mut con, &otra, "eq").unwrap();
        assert_eq!(r2["anulados"], 2, "los anteriores se anulan, no se borran");
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_repro").unwrap(), 3);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_repro WHERE anulado = 0").unwrap(), 1);
        let malo = json!({ "cuando": "x", "importacion_id": "i1", "eventos": [evento("e4", "no-existe", "Excel")] });
        assert!(aplicar_historial(&mut con, &malo, "eq").is_err(), "un animal que no existe no entra");
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_repro WHERE anulado = 0").unwrap(), 1, "y no queda nada a medias");
    }

    #[test]
    fn las_aspiraciones_no_anulan_el_historial_del_excel_y_un_evento_suelto_no_anula_nada() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        insertar(&con, "importaciones", json!({ "id": "i1", "cabana_id": "el-reino", "fecha": "2026-10-14", "resumen": "{}", "avisos": "[]", "encabezados": "{}", "creado_en": "2026-10-14" }).as_object().unwrap()).unwrap();
        insertar(&con, "animales", animal("a1", "Gyr").as_object().unwrap()).unwrap();
        let excel = json!({ "cuando": "c1", "importacion_id": "i1", "eventos": [evento("e1", "a1", "Excel · IATF")] });
        aplicar_historial(&mut con, &excel, "eq").unwrap();
        let mut asp = evento("e2", "a1", "Planilla de donantes · OPU 05/07/2026");
        asp["tipo"] = json!("aspiracion");
        asp["datos"] = json!("{\"aspirados\":24,\"viables\":18}");
        let donantes = json!({ "cuando": "c2", "importacion_id": "i1", "anular_origen": "Planilla de donantes", "accion": "pasar_aspiraciones", "eventos": [asp] });
        let r = aplicar_historial(&mut con, &donantes, "eq").unwrap();
        assert_eq!(r["anulados"], 0, "pasar las aspiraciones no toca el historial del inventario");
        let r2 = aplicar_historial(&mut con, &donantes_otra_vez(), "eq").unwrap();
        assert_eq!(r2["anulados"], 1, "volver a pasarlas reemplaza solo las aspiraciones");
        let suelto = json!({ "cuando": "c4", "importacion_id": "i1", "anular_origen": "", "accion": "agregar_evento", "eventos": [evento("e4", "a1", "Registro manual · llegó preñada")] });
        assert_eq!(aplicar_historial(&mut con, &suelto, "eq").unwrap()["anulados"], 0);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_repro WHERE anulado = 0").unwrap(), 3);
        let aud = filas(&con, "SELECT accion FROM auditoria ORDER BY id", []).unwrap();
        assert_eq!(aud.last().unwrap()["accion"], "agregar_evento");
        let d = filas(&con, "SELECT datos FROM eventos_repro WHERE id = 'e3'", []).unwrap();
        assert!(d[0]["datos"].as_str().unwrap().contains("aspirados"));
    }

    fn donantes_otra_vez() -> Value {
        let mut asp = evento("e3", "a1", "Planilla de donantes · OPU 05/07/2026");
        asp["tipo"] = json!("aspiracion");
        asp["datos"] = json!("{\"aspirados\":25,\"viables\":18}");
        json!({ "cuando": "c3", "importacion_id": "i1", "anular_origen": "Planilla de donantes", "eventos": [asp] })
    }

    #[test]
    fn rgd_de_los_toros_con_auditoria_y_se_conserva_al_importar() {
        let mut con = base_en_memoria();
        insertar(&con, "toros", json!({ "id": "t1", "cabana_id": "el-reino", "clave": "TSUNAMI", "nombre": "Tsunami", "veces": 3, "creado_en": "2026-10-14" }).as_object().unwrap()).unwrap();
        let r = aplicar_toros(&mut con, &json!({ "cuando": "2026-10-15T10:00:00", "cambios": [{ "id": "t1", "rgd": "REI-5120" }] }), "eq").unwrap();
        assert_eq!(r["cambiados"], 1);
        let r2 = aplicar_toros(&mut con, &json!({ "cuando": "2026-10-15T10:01:00", "cambios": [{ "id": "t1", "rgd": "REI-5120" }] }), "eq").unwrap();
        assert_eq!(r2["cambiados"], 0, "sin cambio, nada que auditar");
        let aud = filas(&con, "SELECT accion, tabla, detalle FROM auditoria", []).unwrap();
        assert_eq!(aud.len(), 1);
        assert!(aud[0]["detalle"].as_str().unwrap().contains("REI-5120"));
        assert!(aplicar_toros(&mut con, &json!({ "cuando": "x", "cambios": [{ "id": "no-existe", "rgd": "A" }] }), "eq").is_err());
        let nuevo = json!({ "id": "t2", "cabana_id": "el-reino", "clave": "FANTASMA", "nombre": "Fantasma", "rgd": "GYR-T777", "tipo": "semen", "creado_en": "c" });
        let r3 = aplicar_toros(&mut con, &json!({ "cuando": "c4", "cambios": [], "nuevos": [nuevo] }), "eq").unwrap();
        assert_eq!(r3["cambiados"], 1);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM toros WHERE id = 't2' AND rgd = 'GYR-T777' AND anulado = 0").unwrap(), 1);
        assert!(aplicar_toros(&mut con, &json!({ "cuando": "c5", "nuevos": [{ "id": "t3", "cabana_id": "el-reino", "clave": "X", "nombre": " ", "creado_en": "c" }] }), "eq").is_err());
        // v0.9.27: nombre, raza y nota editables; quitar y volver a poner, con auditoría
        let r4 = aplicar_toros(&mut con, &json!({ "cuando": "c6", "cambios": [{ "id": "t1", "nombre": "Tsunami FIV", "raza": "Nelore", "escrito_como": "[\"Tsunami\"]" }] }), "eq").unwrap();
        assert_eq!(r4["cambiados"], 1);
        assert_eq!(filas(&con, "SELECT nombre, raza FROM toros WHERE id = 't1'", []).unwrap()[0]["nombre"], "Tsunami FIV");
        assert!(aplicar_toros(&mut con, &json!({ "cuando": "c7", "cambios": [{ "id": "t1", "nombre": "  " }] }), "eq").is_err());
        aplicar_toros(&mut con, &json!({ "cuando": "c8", "cambios": [{ "id": "t2", "quitado": 1, "motivo": "Era el chip de una vaca" }] }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM toros WHERE id = 't2' AND quitado = 1 AND anulado = 0").unwrap(), 1);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM auditoria WHERE accion = 'toro_quitado' AND detalle LIKE '%chip de una vaca%'").unwrap(), 1);
        aplicar_toros(&mut con, &json!({ "cuando": "c9", "cambios": [{ "id": "t2", "quitado": 0 }] }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM auditoria WHERE accion = 'toro_restaurado'").unwrap(), 1);
        // v0.9.28: proporción racial de un toro Girolando
        aplicar_toros(&mut con, &json!({ "cuando": "c10", "cambios": [{ "id": "t2", "raza": "Girolando", "proporcion": "5/8" }] }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM toros WHERE id = 't2' AND proporcion = '5/8'").unwrap(), 1);
    }

    fn importacion_i1(con: &Connection) {
        insertar(con, "importaciones", json!({ "id": "i1", "cabana_id": "el-reino", "fecha": "2026-10-14", "resumen": "{}", "avisos": "[]", "encabezados": "{}", "creado_en": "2026-10-14" }).as_object().unwrap()).unwrap();
    }

    fn producto(id: &str, clave: &str) -> Value {
        json!({ "id": id, "cabana_id": "el-reino", "clave": clave, "nombre": "Vacuna antirrábica", "tipo": "Vacuna", "creado_en": "2026-10-16" })
    }

    fn ev_sanidad(id: &str, animal: &str, producto: &str) -> Value {
        json!({ "id": id, "cabana_id": "el-reino", "animal_id": animal, "importacion_id": "i1", "producto_id": producto, "fecha": "2026-05-01",
                "fecha_aprox": 1, "tipo": "aplicacion", "producto": "Vacuna antirrábica", "trabajo": "Vacuna antirrábica · mayo 2026",
                "origen": "Excel · INVENTARIO GENERAL · VACUNA RABIA (columna CH)", "creado_en": "2026-10-16" })
    }

    #[test]
    fn pasa_lo_sanitario_sin_repetir_productos_y_lo_puede_volver_a_pasar() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        importacion_i1(&con);
        insertar(&con, "animales", animal("a1", "Nelore").as_object().unwrap()).unwrap();
        insertar(&con, "animales", animal("a2", "Gyr").as_object().unwrap()).unwrap();
        let datos = json!({ "cuando": "2026-10-16T08:00:00", "importacion_id": "i1", "anular_origen": "Excel", "preferencias": "{\"x\":1}",
                            "productos": [producto("p1", "VAC-RABIA")], "eventos": [ev_sanidad("s1", "a1", "p1"), ev_sanidad("s2", "a2", "p1")] });
        let r = aplicar_sanidad(&mut con, &datos, "eq").unwrap();
        assert_eq!(r["insertados"], 2);
        assert_eq!(r["productosNuevos"], 1);
        assert_eq!(config(&con, "sanidad_pasar").unwrap().as_deref(), Some("{\"x\":1}"), "recuerda lo elegido");
        // otra vez: el producto con la misma clave no se repite y los eventos anteriores se anulan
        let otra = json!({ "cuando": "2026-10-16T09:00:00", "importacion_id": "i1", "anular_origen": "Excel",
                           "productos": [producto("p9", "VAC-RABIA")], "eventos": [ev_sanidad("s3", "a1", "p9")] });
        let r2 = aplicar_sanidad(&mut con, &otra, "eq").unwrap();
        assert_eq!(r2["anulados"], 2);
        assert_eq!(r2["productosNuevos"], 0);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM productos_sanitarios").unwrap(), 1);
        let l = filas(&con, "SELECT producto_id FROM eventos_sanidad WHERE anulado = 0", []).unwrap();
        assert_eq!(l.len(), 1);
        assert_eq!(l[0]["producto_id"], "p1", "usa el producto que ya estaba");
        // un evento de un animal que no existe no entra, y no queda nada a medias
        let malo = json!({ "cuando": "x", "importacion_id": "i1", "anular_origen": "Excel",
                           "productos": [producto("p5", "DESP-IVERMECTINA")], "eventos": [ev_sanidad("s4", "no-existe", "p5")] });
        assert!(aplicar_sanidad(&mut con, &malo, "eq").is_err());
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_sanidad WHERE anulado = 0").unwrap(), 1);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM productos_sanitarios").unwrap(), 1);
        // un evento suelto (sin anular_origen) solo agrega
        let suelto = json!({ "cuando": "y", "importacion_id": "i1", "anular_origen": "", "eventos": [ev_sanidad("s5", "a2", "p1")] });
        assert_eq!(aplicar_sanidad(&mut con, &suelto, "eq").unwrap()["anulados"], 0);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_sanidad WHERE anulado = 0").unwrap(), 2);
        assert!(TABLAS.contains(&"eventos_sanidad") && !TABLAS.contains(&"productos_sanitarios"), "una importación nueva no anula los productos");
    }

    fn ev_trabajo(id: &str, animal: &str, tipo: &str, valor: Value) -> Value {
        json!({ "id": id, "cabana_id": "el-reino", "animal_id": animal, "importacion_id": "i1", "fecha": "2026-08-20", "fecha_aprox": 0,
                "tipo": tipo, "trabajo": "Pesaje · 20/08/2026", "valor": valor, "texto": "", "nota": "", "resultado": "",
                "origen": "Excel · INVENTARIO GENERAL · PESAJE 20/08/26 (columna AC)", "creado_en": "2026-10-20" })
    }

    #[test]
    fn pasa_los_pesos_y_los_puede_volver_a_pasar() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        importacion_i1(&con);
        insertar(&con, "animales", animal("a1", "Nelore").as_object().unwrap()).unwrap();
        insertar(&con, "animales", animal("a2", "Gyr").as_object().unwrap()).unwrap();
        let datos = json!({ "cuando": "2026-10-20T08:00:00", "importacion_id": "i1", "anular_origen": "Excel", "preferencias": "{\"p\":1}",
                            "eventos": [ev_trabajo("t1", "a1", "peso", json!(412.0)), ev_trabajo("t2", "a2", "cc", json!(3.2))] });
        let r = aplicar_trabajos(&mut con, &datos, "eq").unwrap();
        assert_eq!(r["insertados"], 2);
        assert_eq!(config(&con, "pesos_pasar").unwrap().as_deref(), Some("{\"p\":1}"), "recuerda lo elegido");
        let l = filas(&con, "SELECT valor FROM eventos_trabajo WHERE id = 't2'", []).unwrap();
        assert_eq!(l[0]["valor"], 3.2, "la condición corporal guarda decimales");
        // otra vez: lo anterior se anula y se reemplaza
        let otra = json!({ "cuando": "2026-10-20T09:00:00", "importacion_id": "i1", "anular_origen": "Excel",
                           "eventos": [ev_trabajo("t3", "a1", "peso", json!(415.0))] });
        let r2 = aplicar_trabajos(&mut con, &otra, "eq").unwrap();
        assert_eq!(r2["anulados"], 2);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_trabajo WHERE anulado = 0").unwrap(), 1);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_trabajo").unwrap(), 3, "nada se borra");
        // un dato de un animal que no existe no entra, y no queda nada a medias
        let malo = json!({ "cuando": "x", "importacion_id": "i1", "anular_origen": "Excel", "eventos": [ev_trabajo("t4", "no-existe", "peso", json!(1.0))] });
        assert!(aplicar_trabajos(&mut con, &malo, "eq").is_err());
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_trabajo WHERE anulado = 0").unwrap(), 1);
        // un dato suelto (sin anular_origen) solo agrega
        let suelto = json!({ "cuando": "y", "importacion_id": "i1", "anular_origen": "", "eventos": [ev_trabajo("t5", "a2", "asistencia", Value::Null)] });
        assert_eq!(aplicar_trabajos(&mut con, &suelto, "eq").unwrap()["anulados"], 0);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_trabajo WHERE anulado = 0").unwrap(), 2);
        assert!(TABLAS.contains(&"eventos_trabajo"), "una importación nueva anula los del Excel (los de la manga se conservan)");
    }

    fn jornada(id: &str) -> Value {
        json!({ "id": id, "cabana_id": "el-reino", "nombre": "Día 0 L.A. VACIAS · 20/10/2026", "tipo": "Día 0", "fecha": "2026-10-20",
                "actividades": "{\"calif\":true,\"peso\":true,\"cc\":true}", "alcance": "{\"lotes\":[\"L.A. VACIAS\"],\"animales\":[]}",
                "nota": "", "estado": "abierta", "creado_en": "2026-10-20T08:00:00" })
    }

    fn pasada(id: &str, animal: &str, orden: i64) -> Value {
        json!({ "id": id, "cabana_id": "el-reino", "jornada_id": "j1", "animal_id": animal, "hora": "10:05:00", "orden": orden,
                "datos": "{\"peso\":412}", "creado_en": "2026-10-20T10:05:00" })
    }

    fn ev_manga(id: &str, animal: &str, pasada: &str, tipo: &str, valor: Value) -> Value {
        json!({ "id": id, "cabana_id": "el-reino", "animal_id": animal, "pasada_id": pasada, "fecha": "2026-10-20", "fecha_aprox": 0,
                "tipo": tipo, "trabajo": "Día 0 L.A. VACIAS · 20/10/2026", "valor": valor, "texto": "", "nota": "", "resultado": "Vino",
                "origen": "Manga · Día 0 L.A. VACIAS · 20/10/2026 · 10:05", "creado_en": "2026-10-20T10:05:00" })
    }

    #[test]
    fn jornada_pasadas_y_lo_de_la_manga_sobrevive_a_una_importacion() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        importacion_i1(&con);
        let mut a1 = animal("a1", "Nelore");
        a1["eid"] = json!("982000456570419");
        a1["importacion_id"] = json!("i1");
        insertar(&con, "animales", a1.as_object().unwrap()).unwrap();
        insertar(&con, "animales", animal("a2", "Gyr").as_object().unwrap()).unwrap();
        // jornada nueva y un cambio
        let r = aplicar_jornada(&mut con, &json!({ "cuando": "c", "jornada": jornada("j1") }), "eq").unwrap();
        assert_eq!(r["nueva"], true);
        let r = aplicar_jornada(&mut con, &json!({ "cuando": "c2", "jornada": { "id": "j1", "estado": "cerrada", "cerrada_en": "c2" } }), "eq").unwrap();
        assert_eq!(r["nueva"], false);
        assert_eq!(filas(&con, "SELECT estado FROM jornadas WHERE id = 'j1'", []).unwrap()[0]["estado"], "cerrada");
        assert!(aplicar_jornada(&mut con, &json!({ "cuando": "c3", "jornada": { "id": "j1", "anulado": 1 } }), "eq").is_err(), "solo los campos editables");
        // una pasada con su peso y su asistencia; corregida, lo anterior se anula
        let r = aplicar_pasada(&mut con, &json!({ "cuando": "c4", "pasada": pasada("p1", "a1", 1),
            "eventos": [ev_manga("m1", "a1", "p1", "asistencia", Value::Null), ev_manga("m2", "a1", "p1", "peso", json!(412.0))] }), "eq").unwrap();
        assert_eq!(r["eventos"], 2);
        let r = aplicar_pasada(&mut con, &json!({ "cuando": "c5", "pasada": pasada("p1", "a1", 1),
            "eventos": [ev_manga("m3", "a1", "p1", "asistencia", Value::Null), ev_manga("m4", "a1", "p1", "peso", json!(415.0))] }), "eq").unwrap();
        assert_eq!(r["anulados"], 2);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM pasadas WHERE anulado = 0").unwrap(), 1);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_trabajo WHERE anulado = 0").unwrap(), 2);
        // otra pasada de a2, anulada
        aplicar_pasada(&mut con, &json!({ "cuando": "c6", "pasada": pasada("p2", "a2", 2), "eventos": [ev_manga("m5", "a2", "p2", "asistencia", Value::Null)] }), "eq").unwrap();
        let r = aplicar_anular_pasada(&mut con, &json!({ "cuando": "c7", "id": "p2", "motivo": "leído dos veces" }), "eq").unwrap();
        assert_eq!(r["anulados"], 1);
        assert!(aplicar_anular_pasada(&mut con, &json!({ "cuando": "c8", "id": "p2" }), "eq").is_err(), "ya estaba anulada");
        // un peso del Excel, para ver que sí se anula al importar
        aplicar_trabajos(&mut con, &json!({ "cuando": "c9", "importacion_id": "i1", "anular_origen": "", "eventos": [ev_trabajo("t1", "a1", "peso", json!(400.0))] }), "eq").unwrap();
        // importación nueva: a1 vuelve con otro id (b1) y a2 no está más
        let mut b1 = animal("b1", "Nelore");
        b1["eid"] = json!("982000456570419");
        b1["importacion_id"] = json!("i2");
        let datos = json!({ "cuando": "2026-10-21T08:00:00", "usuario": "", "reenlaces": [{ "antes": "a1", "despues": "b1" }],
            "importaciones": [{ "id": "i2", "cabana_id": "el-reino", "fecha": "2026-10-21", "resumen": "{}", "avisos": "[]", "encabezados": "{}", "creado_en": "2026-10-21" }],
            "animales": [b1] });
        let r = aplicar_importacion(&mut con, &datos, "eq", None).unwrap();
        assert_eq!(r["mangaReenlazados"], 2, "la asistencia y el peso de la manga siguen a b1");
        assert_eq!(r["mangaSinAnimal"], 0);
        let l = filas(&con, "SELECT id, animal_id FROM eventos_trabajo WHERE anulado = 0 ORDER BY id", []).unwrap();
        assert_eq!(l.len(), 2);
        assert!(l.iter().all(|x| x["animal_id"] == "b1"));
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_trabajo WHERE id = 't1' AND anulado = 1").unwrap(), 1, "lo del Excel sí se anula");
        assert_eq!(filas(&con, "SELECT animal_id FROM pasadas WHERE id = 'p1'", []).unwrap()[0]["animal_id"], "b1");
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM jornadas WHERE anulado = 0").unwrap(), 1, "las jornadas no se anulan");
        // una pasada de un animal que no volvió a enlazarse queda anulada
        let mut c1 = animal("c1", "Gyr");
        c1["importacion_id"] = json!("i3");
        aplicar_pasada(&mut con, &json!({ "cuando": "d1", "pasada": pasada("p3", "b1", 3), "eventos": [ev_manga("m6", "b1", "p3", "asistencia", Value::Null)] }), "eq").unwrap();
        let datos = json!({ "cuando": "2026-10-22T08:00:00", "usuario": "", "reenlaces": [],
            "importaciones": [{ "id": "i3", "cabana_id": "el-reino", "fecha": "2026-10-22", "resumen": "{}", "avisos": "[]", "encabezados": "{}", "creado_en": "2026-10-22" }],
            "animales": [c1] });
        let r = aplicar_importacion(&mut con, &datos, "eq", None).unwrap();
        assert_eq!(r["mangaSinAnimal"], 5, "2 pasadas y 3 eventos sin animal en el Excel nuevo");
        assert!(OTRAS_TABLAS.contains(&"jornadas") && OTRAS_TABLAS.contains(&"pasadas"));
    }

    #[test]
    fn eliminar_jornadas_y_campanas_anula_todo_lo_cargado() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        insertar(&con, "animales", animal("a1", "Nelore").as_object().unwrap()).unwrap();
        importacion_i1(&con);
        insertar(&con, "animales", animal("a2", "Gyr").as_object().unwrap()).unwrap();
        aplicar_jornada(&mut con, &json!({ "cuando": "c", "jornada": jornada("j1") }), "eq").unwrap();
        let vacuna = json!({ "id": "s1", "cabana_id": "el-reino", "animal_id": "a1", "fecha": "2026-10-20", "fecha_aprox": 0, "tipo": "aplicacion",
            "producto": "Aftosa", "trabajo": "Día 0", "dosis": "2 ml", "origen": "Manga", "creado_en": "c" });
        aplicar_pasada(&mut con, &json!({ "cuando": "c1", "pasada": pasada("p1", "a1", 1),
            "eventos": [ev_manga("m1", "a1", "p1", "asistencia", Value::Null), ev_manga("m2", "a1", "p1", "peso", json!(412.0))], "eventos_sanidad": [vacuna] }), "eq").unwrap();
        aplicar_pasada(&mut con, &json!({ "cuando": "c2", "pasada": pasada("p2", "a2", 2), "eventos": [ev_manga("m3", "a2", "p2", "asistencia", Value::Null)] }), "eq").unwrap();
        // un peso del Excel (sin pasada) no se toca
        aplicar_trabajos(&mut con, &json!({ "cuando": "c3", "anular_origen": "", "eventos": [ev_trabajo("t1", "a1", "peso", json!(400.0))] }), "eq").unwrap();
        let r = aplicar_anular_jornadas(&mut con, &json!({ "cuando": "c4", "jornadas": ["j1"], "motivo": "de prueba" }), "eq").unwrap();
        assert_eq!(r["jornadas"], 1);
        assert_eq!(r["pasadas"], 2);
        assert_eq!(r["eventos"], 3);
        assert_eq!(r["sanidad"], 1);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM jornadas WHERE anulado = 0").unwrap(), 0);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_trabajo WHERE anulado = 0").unwrap(), 1, "solo queda el del Excel");
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM auditoria WHERE accion = 'jornada_anulada'").unwrap(), 1);
        assert!(aplicar_anular_jornadas(&mut con, &json!({ "cuando": "c5", "jornadas": ["j1"] }), "eq").is_err(), "ya estaba eliminada");
        // una campaña: sus animales y sus jornadas
        let camp = json!({ "id": "k1", "cabana_id": "el-reino", "nombre": "Prueba", "tipo": "Vacunación", "desde": "2026-10-20", "tropas": "[]", "estado": "abierta", "creado_en": "c" });
        let miembro = json!({ "id": "km1", "cabana_id": "el-reino", "campana_id": "k1", "animal_id": "a1", "tropa_destino": "", "toro": "", "creado_en": "c" });
        aplicar_campana(&mut con, &json!({ "cuando": "c6", "campana": camp, "animales": [miembro] }), "eq").unwrap();
        let mut j2 = jornada("j2");
        j2["campana_id"] = json!("k1");
        aplicar_jornada(&mut con, &json!({ "cuando": "c7", "jornada": j2 }), "eq").unwrap();
        let mut p3 = pasada("p3", "a1", 1);
        p3["jornada_id"] = json!("j2");
        aplicar_pasada(&mut con, &json!({ "cuando": "c8", "pasada": p3, "eventos": [ev_manga("m4", "a1", "p3", "asistencia", Value::Null)] }), "eq").unwrap();
        let r = aplicar_anular_jornadas(&mut con, &json!({ "cuando": "c9", "jornadas": [], "campana": "k1", "motivo": "" }), "eq").unwrap();
        assert_eq!(r["campana"], 1);
        assert_eq!(r["jornadas"], 1);
        assert_eq!(r["pasadas"], 1);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM campanas WHERE anulado = 0").unwrap(), 0);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM campana_animales WHERE anulado = 0").unwrap(), 0);
        assert!(aplicar_anular_jornadas(&mut con, &json!({ "cuando": "d", "jornadas": [] }), "eq").is_err(), "nada que eliminar");
    }

    #[test]
    fn la_manga_aplica_lo_sanitario_y_da_de_alta_con_procedencia() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        insertar(&con, "animales", animal("a1", "Nelore").as_object().unwrap()).unwrap();
        aplicar_jornada(&mut con, &json!({ "cuando": "c", "jornada": jornada("j1") }), "eq").unwrap();
        let vacuna = |id: &str| json!({ "id": id, "cabana_id": "el-reino", "animal_id": "a1", "fecha": "2026-10-20", "fecha_aprox": 0,
            "tipo": "aplicacion", "producto": "Aftosa", "trabajo": "Día 0 L.A. VACIAS · 20/10/2026", "dosis": "2 ml",
            "origen": "Manga · Día 0 L.A. VACIAS · 20/10/2026 · 10:05", "creado_en": "c" });
        let r = aplicar_pasada(&mut con, &json!({ "cuando": "c1", "pasada": pasada("p1", "a1", 1),
            "eventos": [ev_manga("m1", "a1", "p1", "asistencia", Value::Null)], "eventos_sanidad": [vacuna("s1")] }), "eq").unwrap();
        assert_eq!(r["sanidad"], 1);
        assert_eq!(filas(&con, "SELECT pasada_id FROM eventos_sanidad WHERE id = 's1'", []).unwrap()[0]["pasada_id"], "p1", "queda enlazada con su pasada");
        // corregida sin la vacuna: la aplicación anterior se anula
        let r = aplicar_pasada(&mut con, &json!({ "cuando": "c2", "pasada": pasada("p1", "a1", 1), "eventos": [] }), "eq").unwrap();
        assert_eq!(r["sanidad_anulados"], 1);
        aplicar_pasada(&mut con, &json!({ "cuando": "c3", "pasada": pasada("p1", "a1", 1), "eventos": [], "eventos_sanidad": [vacuna("s2")] }), "eq").unwrap();
        let r = aplicar_anular_pasada(&mut con, &json!({ "cuando": "c4", "id": "p1" }), "eq").unwrap();
        assert_eq!(r["sanidad"], 1, "anular la pasada anula lo sanitario");
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_sanidad WHERE anulado = 0").unwrap(), 0);
        // alta con procedencia, marca y fecha de ingreso; se pueden corregir desde la planilla
        let mut nuevo = animal("a9", "Nelore");
        nuevo["procedencia"] = json!("Remate Santa Cruz");
        nuevo["marca"] = json!("R");
        nuevo["fecha_ingreso"] = json!("2026-10-20");
        let r = aplicar_cambios(&mut con, &json!({ "cuando": "c5", "usuario": "", "hoy": "2026-10-20", "nuevos": [nuevo],
            "cambios": [{ "id": "a9", "antes": {}, "despues": { "marca": "RE" } }] }), "eq").unwrap();
        assert_eq!(r["nuevos"], 1);
        let f = filas(&con, "SELECT procedencia, marca, fecha_ingreso FROM animales WHERE id = 'a9'", []).unwrap();
        assert_eq!(f[0]["procedencia"], "Remate Santa Cruz");
        assert_eq!(f[0]["marca"], "RE");
        assert_eq!(f[0]["fecha_ingreso"], "2026-10-20");
        // el plan de la campaña se puede cambiar
        let c = json!({ "id": "c1", "cabana_id": "el-reino", "nombre": "Destete", "tipo": "Destete", "desde": "2026-10-25", "creado_en": "c" });
        aplicar_campana(&mut con, &json!({ "cuando": "c6", "campana": c }), "eq").unwrap();
        aplicar_campana(&mut con, &json!({ "cuando": "c7", "campana": { "id": "c1", "plan": "{\"dias\":[]}" } }), "eq").unwrap();
        assert_eq!(filas(&con, "SELECT plan FROM campanas WHERE id = 'c1'", []).unwrap()[0]["plan"], "{\"dias\":[]}");
    }

    #[test]
    fn campana_con_sus_animales_tropas_y_toros() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        insertar(&con, "animales", animal("a1", "Nelore").as_object().unwrap()).unwrap();
        insertar(&con, "animales", animal("a2", "Nelore").as_object().unwrap()).unwrap();
        let c = json!({ "id": "c1", "cabana_id": "el-reino", "nombre": "IATF octubre", "tipo": "Protocolo IATF", "desde": "2026-10-25", "tropas": "[\"TORO A\"]", "creado_en": "c" });
        let m = |id: &str, a: &str| json!({ "id": id, "cabana_id": "el-reino", "campana_id": "c1", "animal_id": a, "tropa_destino": "", "toro": "", "creado_en": "c" });
        let r = aplicar_campana(&mut con, &json!({ "cuando": "c", "campana": c, "animales": [m("m1", "a1"), m("m2", "a2")] }), "eq").unwrap();
        assert_eq!(r["nueva"], true);
        assert_eq!(r["animales"], 2);
        let r = aplicar_campana(&mut con, &json!({ "cuando": "c2", "campana": { "id": "c1", "estado": "cerrada" },
            "cambios_animales": [{ "id": "m1", "toro": "Tsunami (RGD REI-5120)", "tropa_destino": "TORO A", "semen": "Sexado" }] }), "eq").unwrap();
        assert_eq!(r["cambiados"], 3);
        let f = filas(&con, "SELECT toro, tropa_destino, semen FROM campana_animales WHERE id = 'm1'", []).unwrap();
        assert_eq!(f[0]["toro"], "Tsunami (RGD REI-5120)");
        assert_eq!(f[0]["semen"], "Sexado");
        assert_eq!(filas(&con, "SELECT estado FROM campanas WHERE id = 'c1'", []).unwrap()[0]["estado"], "cerrada");
        aplicar_campana(&mut con, &json!({ "cuando": "c3", "campana": { "id": "c1" }, "animales": [m("m3", "a2")] }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM campana_animales WHERE anulado = 0").unwrap(), 1, "la lista nueva reemplaza la anterior");
        let malo = json!({ "id": "m9", "cabana_id": "el-reino", "campana_id": "c1", "animal_id": "no-existe", "creado_en": "c" });
        assert!(aplicar_campana(&mut con, &json!({ "cuando": "c4", "campana": { "id": "c1" }, "animales": [malo] }), "eq").is_err());
    }

    #[test]
    fn parto_con_peso_al_nacer_y_anulacion() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        insertar(&con, "animales", animal("m1", "Nelore").as_object().unwrap()).unwrap();
        let mut cria = animal("c1", "Nelore");
        cria["peso_nacimiento"] = json!(32.5);
        cria["separado_madre"] = json!(1);
        insertar(&con, "animales", cria.as_object().unwrap()).unwrap();
        let f = json!({ "id": "p1", "cabana_id": "el-reino", "madre_id": "m1", "fecha": "2026-10-25", "tipo": "Normal",
            "crias": "[{\"animalId\":\"c1\",\"ternero\":\"T-1\",\"peso\":32.5,\"viva\":true}]", "al_pie": 0, "separado": 1, "creado_en": "c" });
        aplicar_parto(&mut con, &json!({ "cuando": "c", "parto": f }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM partos WHERE anulado = 0").unwrap(), 1);
        assert_eq!(filas(&con, "SELECT peso_nacimiento FROM animales WHERE id = 'c1'", []).unwrap()[0]["peso_nacimiento"], 32.5);
        assert!(EDITABLES.contains(&"peso_nacimiento") && EDITABLES.contains(&"separado_madre"));
        aplicar_parto(&mut con, &json!({ "cuando": "c2", "anular": "p1", "motivo": "error" }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM partos WHERE anulado = 0").unwrap(), 0);
        assert!(aplicar_parto(&mut con, &json!({ "cuando": "c3", "anular": "p1" }), "eq").is_err());
        let malo = json!({ "id": "p2", "cabana_id": "el-reino", "madre_id": "no-existe", "fecha": "2026-10-25", "tipo": "Normal", "crias": "[]", "creado_en": "c" });
        assert!(aplicar_parto(&mut con, &json!({ "cuando": "c", "parto": malo }), "eq").is_err());
    }

    #[test]
    fn plan_de_pesaje_con_sus_animales_y_reenlace() {
        let mut con = base_en_memoria();
        for id in ["a1", "a2"] {
            insertar(&con, "animales", animal(id, "Nelore").as_object().unwrap()).unwrap();
        }
        let p = json!({ "id": "p1", "cabana_id": "el-reino", "nombre": "Destetes cada 15 días", "frecuencia": 15, "desde": "2026-10-01",
            "peso": 1, "cc": 1, "estado": "activo", "creado_en": "c" });
        let m = |id: &str, a: &str| json!({ "id": id, "cabana_id": "el-reino", "plan_id": "p1", "animal_id": a, "creado_en": "c" });
        let r = aplicar_plan_pesaje(&mut con, &json!({ "cuando": "c", "plan": p, "animales": [m("m1", "a1"), m("m2", "a2")] }), "eq").unwrap();
        assert_eq!(r["nuevo"], true);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM plan_animales WHERE anulado = 0").unwrap(), 2);
        aplicar_plan_pesaje(&mut con, &json!({ "cuando": "c2", "plan": { "id": "p1", "frecuencia": 21, "estado": "terminado" } }), "eq").unwrap();
        let f = filas(&con, "SELECT frecuencia, estado FROM planes_pesaje WHERE id = 'p1'", []).unwrap();
        assert_eq!((f[0]["frecuencia"].as_i64(), f[0]["estado"].as_str()), (Some(21), Some("terminado")));
        assert!(aplicar_plan_pesaje(&mut con, &json!({ "cuando": "c3", "plan": { "id": "p1", "frecuencia": 0 } }), "eq").is_err());
        aplicar_plan_pesaje(&mut con, &json!({ "cuando": "c4", "plan": { "id": "p1" }, "animales": [m("m3", "a2")] }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM plan_animales WHERE anulado = 0").unwrap(), 1, "la lista nueva reemplaza la anterior");
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM plan_animales").unwrap(), 3, "lo anterior queda anulado, no se borra");
        let malo = json!({ "id": "m9", "cabana_id": "el-reino", "plan_id": "p1", "animal_id": "no-existe", "creado_en": "c" });
        assert!(aplicar_plan_pesaje(&mut con, &json!({ "cuando": "c5", "plan": { "id": "p1" }, "animales": [malo] }), "eq").is_err());
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM auditoria WHERE accion LIKE 'plan_pesaje%'").unwrap(), 4);
        // una importación nueva: el plan sigue y su animal se enlaza con el animal nuevo
        let datos = json!({ "cuando": "2026-10-26T08:00:00", "usuario": "", "reenlaces": [{ "antes": "a2", "despues": "b2" }],
            "animales": [animal("b2", "Nelore")] });
        aplicar_importacion(&mut con, &datos, "eq", None).unwrap();
        assert_eq!(filas(&con, "SELECT animal_id FROM plan_animales WHERE anulado = 0", []).unwrap()[0]["animal_id"], "b2");
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM planes_pesaje WHERE anulado = 0").unwrap(), 1);
        assert!(OTRAS_TABLAS.contains(&"planes_pesaje") && OTRAS_TABLAS.contains(&"plan_animales"));
    }

    #[test]
    fn recordatorios_nuevo_hecho_y_quitado() {
        let mut con = base_en_memoria();
        let f = json!({ "id": "r1", "cabana_id": "el-reino", "fecha": "2026-10-30", "texto": "Llega el semen", "creado_en": "c" });
        aplicar_recordatorio(&mut con, &json!({ "cuando": "c", "nuevo": f }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM recordatorios WHERE anulado = 0 AND hecho = 0").unwrap(), 1);
        aplicar_recordatorio(&mut con, &json!({ "cuando": "c2", "hecho": { "id": "r1", "hecho": true } }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM recordatorios WHERE hecho = 1").unwrap(), 1);
        aplicar_recordatorio(&mut con, &json!({ "cuando": "c3", "quitar": "r1" }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM recordatorios WHERE anulado = 0").unwrap(), 0, "no se borra: queda anulado");
        assert!(aplicar_recordatorio(&mut con, &json!({ "cuando": "c4", "quitar": "r1" }), "eq").is_err());
        assert!(aplicar_recordatorio(&mut con, &json!({ "cuando": "c5", "hecho": { "id": "nada", "hecho": true } }), "eq").is_err());
    }

    #[test]
    fn vacunas_obligatorias_sembradas_cambio_y_quitada() {
        let mut con = base_en_memoria();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM vacunas_obligatorias WHERE anulado = 0 AND por_confirmar = 0").unwrap(), 5, "el calendario viene sembrado y confirmado");
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM vacunas_obligatorias WHERE id = 'regla-brucelosis-c19' AND sexo = 'Hembra' AND solo_en_ventana = 1").unwrap(), 1);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM vacunas_obligatorias WHERE id = 'regla-rabia' AND cada_dias = 365").unwrap(), 1);
        let f = json!({ "id": "v1", "cabana_id": "el-reino", "vacuna": "Aftosa", "palabras": "[\"aftosa\"]", "dosis": "[]", "sexo": "", "categorias": "[]", "cada_dias": 180, "creado_en": "c" });
        aplicar_vacuna_obligatoria(&mut con, &json!({ "cuando": "c", "nueva": f }), "eq").unwrap();
        aplicar_vacuna_obligatoria(&mut con, &json!({ "cuando": "c2", "cambio": { "id": "regla-reproductiva", "edad_servicio_meses": 20, "activa": 0 } }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM vacunas_obligatorias WHERE edad_servicio_meses = 20 AND activa = 0 AND modificado_en = 'c2'").unwrap(), 1);
        assert!(aplicar_vacuna_obligatoria(&mut con, &json!({ "cuando": "c3", "cambio": { "id": "v1", "anulado": 1 } }), "eq").is_err(), "anulado no es editable");
        assert!(aplicar_vacuna_obligatoria(&mut con, &json!({ "cuando": "c3", "nueva": { "id": "v2", "cabana_id": "el-reino", "vacuna": " ", "creado_en": "c" } }), "eq").is_err());
        aplicar_vacuna_obligatoria(&mut con, &json!({ "cuando": "c4", "quitar": "v1" }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM vacunas_obligatorias WHERE anulado = 1").unwrap(), 1, "no se borra: queda anulada");
        assert!(aplicar_vacuna_obligatoria(&mut con, &json!({ "cuando": "c5", "quitar": "v1" }), "eq").is_err());
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM auditoria WHERE tabla = 'vacunas_obligatorias'").unwrap(), 3);
    }

    #[test]
    fn quitar_vacas_de_un_control_lechero() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        insertar(&con, "animales", animal("a1", "Nelore").as_object().unwrap()).unwrap();
        let ev = json!({ "id": "l1", "cabana_id": "el-reino", "animal_id": "a1", "importacion_id": null, "fecha": "2026-09-11", "fecha_aprox": 0,
            "tipo": "leche", "trabajo": "Control lechero · 11/09/2026", "valor": 9.5, "texto": "En producción", "nota": "", "resultado": "",
            "origen": "Leche · Excel · LECHERÍA · fila 8", "creado_en": "c" });
        aplicar_trabajos(&mut con, &json!({ "cuando": "c", "importacion_id": "", "eventos": [ev], "anular_origen": "" }), "eq").unwrap();
        let r = aplicar_trabajos(&mut con, &json!({ "cuando": "c2", "importacion_id": "", "eventos": [], "anular_origen": "", "accion": "quitar_de_control",
            "anular_ids": ["l1"], "motivo": "Nelore: no es de lechería", "leche_quitados": "[\"a1|2026-09-11\"]" }), "eq").unwrap();
        assert_eq!(r["anulados"], 1);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM eventos_trabajo WHERE anulado = 0").unwrap(), 0);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM auditoria WHERE accion = 'quitar_de_control' AND registro_id = 'l1'").unwrap(), 1);
        assert_eq!(config(&con, "leche_quitados").unwrap().as_deref(), Some("[\"a1|2026-09-11\"]"));
        assert!(aplicar_trabajos(&mut con, &json!({ "cuando": "c3", "importacion_id": "", "eventos": [], "anular_origen": "", "anular_ids": ["l1"] }), "eq").is_err(), "ya estaba quitada");
    }

    #[test]
    fn guarda_los_nombres_de_las_cruzas() {
        let mut con = base_en_memoria();
        aplicar_trabajos(&mut con, &json!({ "cuando": "c", "importacion_id": "", "eventos": [], "anular_origen": "", "cruzas_raza": "{\"Nelore|Gyr\":\"Nelgyr\"}" }), "eq").unwrap();
        assert_eq!(config(&con, "cruzas_raza").unwrap().as_deref(), Some("{\"Nelore|Gyr\":\"Nelgyr\"}"));
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM auditoria WHERE accion = 'cruzas_raza'").unwrap(), 1);
    }

    #[test]
    fn alerta_de_manga_nueva_vista_y_quitada() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        insertar(&con, "animales", animal("a1", "Nelore").as_object().unwrap()).unwrap();
        let f = json!({ "id": "m1", "cabana_id": "el-reino", "animal_id": "a1", "texto": "Revisar la pata trasera", "fecha": "2026-10-25", "jornada": "Pesaje", "pasada_id": "p1", "creado_en": "c" });
        aplicar_alerta_manga(&mut con, &json!({ "cuando": "c", "nueva": f }), "eq").unwrap();
        assert!(aplicar_alerta_manga(&mut con, &json!({ "cuando": "c", "nueva": { "id": "m2", "cabana_id": "el-reino", "animal_id": "a1", "texto": " ", "fecha": "2026-10-25", "creado_en": "c" } }), "eq").is_err());
        aplicar_alerta_manga(&mut con, &json!({ "cuando": "c2", "vista": { "id": "m1", "jornada": "Día 0" } }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM alertas_manga WHERE vista = 1 AND vista_jornada = 'Día 0'").unwrap(), 1);
        assert!(aplicar_alerta_manga(&mut con, &json!({ "cuando": "c3", "vista": { "id": "m1", "jornada": "x" } }), "eq").is_err(), "ya estaba vista");
        aplicar_alerta_manga(&mut con, &json!({ "cuando": "c4", "quitar": "m1" }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM alertas_manga WHERE anulado = 0").unwrap(), 0);
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM auditoria WHERE tabla = 'alertas_manga'").unwrap(), 3);
    }

    #[test]
    fn desactiva_y_reactiva_una_alerta() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        insertar(&con, "animales", animal("a1", "Nelore").as_object().unwrap()).unwrap();
        let f = json!({ "id": "s1", "cabana_id": "el-reino", "animal_id": "a1", "tipo": "Parto atrasado", "texto": "Parto atrasado", "motivo": "ya parió", "creado_en": "c" });
        aplicar_alerta(&mut con, &json!({ "cuando": "c", "silenciar": f }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM alertas_silenciadas WHERE anulado = 0").unwrap(), 1);
        aplicar_alerta(&mut con, &json!({ "cuando": "c2", "reactivar": "s1" }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM alertas_silenciadas WHERE anulado = 0").unwrap(), 0);
        assert!(aplicar_alerta(&mut con, &json!({ "cuando": "c3", "reactivar": "s1" }), "eq").is_err());
        let malo = json!({ "id": "s2", "cabana_id": "el-reino", "animal_id": "no-existe", "tipo": "x", "creado_en": "c" });
        assert!(aplicar_alerta(&mut con, &json!({ "cuando": "c", "silenciar": malo }), "eq").is_err());
    }

    #[test]
    fn asocebu_documentos_estados_y_plantillas() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        insertar(&con, "animales", animal("a1", "Nelore").as_object().unwrap()).unwrap();
        let est = |id: &str, estado: &str, origen: &str| json!({ "id": id, "cabana_id": "el-reino", "animal_id": "a1", "etapa": "RGD", "estado": estado, "origen": origen, "creado_en": "c" });
        let r = aplicar_asocebu(&mut con, &json!({ "cuando": "c", "insertar": {
            "asocebu_estados": [est("e1", "Aceptado", "Excel · TRABAJOS_DONANTES · ASOCEBÚ fila 3")],
            "asocebu_documentos": [{ "id": "d1", "cabana_id": "el-reino", "tipo": "CDS", "metodo": "IA", "raza": "Nelore", "numero": 15, "claves": "[]", "creado_en": "c" }],
            "asocebu_plantillas": [{ "id": "p1", "cabana_id": "el-reino", "clave": "CDS-IA", "contenido": "UEs=", "creado_en": "c" }] } }), "eq").unwrap();
        assert_eq!(r["insertados"], 3);
        // volver a pasar la hoja reemplaza lo del Excel; una revisión en la app se suma
        aplicar_asocebu(&mut con, &json!({ "cuando": "c2", "anular_origen": { "tabla": "asocebu_estados", "origen": "Excel" },
            "insertar": { "asocebu_estados": [est("e2", "Aceptado", "Excel · otra vez"), est("e3", "Descartado", "Revisión en la app")] } }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM asocebu_estados WHERE anulado = 0").unwrap(), 2);
        // una plantilla nueva reemplaza la anterior de la misma clave
        aplicar_asocebu(&mut con, &json!({ "cuando": "c3", "insertar": { "asocebu_plantillas": [{ "id": "p2", "cabana_id": "el-reino", "clave": "CDS-IA", "contenido": "UEs=", "creado_en": "c" }] } }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM asocebu_plantillas WHERE anulado = 0").unwrap(), 1);
        aplicar_asocebu(&mut con, &json!({ "cuando": "c4", "anular": { "asocebu_documentos": ["d1"] } }), "eq").unwrap();
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM asocebu_documentos WHERE anulado = 0").unwrap(), 0);
        assert!(aplicar_asocebu(&mut con, &json!({ "cuando": "c", "insertar": { "animales": [{ "id": "x" }] } }), "eq").is_err(), "solo tablas de ASOCEBÚ");
        assert!(aplicar_asocebu(&mut con, &json!({ "cuando": "c", "insertar": { "asocebu_estados": [{ "id": "e9", "cabana_id": "el-reino", "animal_id": "no-existe", "etapa": "RGN", "creado_en": "c" }] } }), "eq").is_err());
        assert!(contar(&con, "SELECT COUNT(*) FROM auditoria WHERE tabla = 'asocebu'").unwrap() >= 4);
    }

    #[test]
    fn productos_con_auditoria_y_cuando_volver_a_aplicar() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        importacion_i1(&con);
        insertar(&con, "animales", animal("a1", "Nelore").as_object().unwrap()).unwrap();
        aplicar_sanidad(&mut con, &json!({ "cuando": "c", "importacion_id": "i1", "anular_origen": "Excel",
            "productos": [producto("p1", "VAC-RABIA")], "eventos": [ev_sanidad("s1", "a1", "p1")] }), "eq").unwrap();
        let r = aplicar_productos(&mut con, &json!({ "cuando": "2026-10-16T10:00:00",
            "nuevos": [{ "id": "p2", "cabana_id": "el-reino", "clave": "TRAT-OXI", "nombre": "Oxitetraciclina", "tipo": "Tratamiento", "creado_en": "c" }],
            "cambios": [{ "id": "p1", "despues": { "retiro_leche": 0, "retiro_carne": 21, "dosis": "2 ml" } }] }), "eq").unwrap();
        assert_eq!(r["nuevos"], 1);
        assert_eq!(r["cambiados"], 1);
        let p = filas(&con, "SELECT retiro_leche, retiro_carne, dosis FROM productos_sanitarios WHERE id = 'p1'", []).unwrap();
        assert_eq!(p[0]["retiro_carne"], 21);
        assert_eq!(p[0]["retiro_leche"], 0);
        let aud = filas(&con, "SELECT detalle FROM auditoria WHERE tabla = 'productos_sanitarios' AND accion = 'editar'", []).unwrap();
        assert!(aud[0]["detalle"].as_str().unwrap().contains("\"retiro_carne\":null"), "guarda el valor anterior");
        assert!(aplicar_productos(&mut con, &json!({ "cuando": "c", "cambios": [{ "id": "p1", "despues": { "anulado": 1 } }] }), "eq").is_err());
        assert!(aplicar_productos(&mut con, &json!({ "cuando": "c", "nuevos": [producto("p3", "VAC-RABIA")] }), "eq").is_err(), "clave repetida");
        let r = aplicar_refuerzo(&mut con, &json!({ "cuando": "c2", "trabajo": "Vacuna antirrábica · mayo 2026", "producto_id": "p1", "repetir_dias": 365 }), "eq").unwrap();
        assert_eq!(r["cambiados"], 1);
        assert_eq!(filas(&con, "SELECT repetir_dias FROM eventos_sanidad WHERE id = 's1'", []).unwrap()[0]["repetir_dias"], 365);
        let r0 = aplicar_refuerzo(&mut con, &json!({ "cuando": "c3", "trabajo": "Vacuna antirrábica · mayo 2026", "producto_id": "p1", "repetir_dias": null }), "eq").unwrap();
        assert_eq!(r0["cambiados"], 1);
        assert!(filas(&con, "SELECT repetir_dias FROM eventos_sanidad WHERE id = 's1'", []).unwrap()[0]["repetir_dias"].is_null(), "sin recordatorio");
        assert!(aplicar_refuerzo(&mut con, &json!({ "cuando": "c", "trabajo": "otro", "producto_id": "p1", "repetir_dias": 30 }), "eq").is_err());
    }

    #[test]
    fn resultados_de_pruebas_se_cargan_despues() {
        let mut con = base_en_memoria();
        con.pragma_update(None, "foreign_keys", 1).unwrap();
        importacion_i1(&con);
        insertar(&con, "animales", animal("a1", "Nelore").as_object().unwrap()).unwrap();
        let mut prueba = ev_sanidad("s1", "a1", "p1");
        prueba["tipo"] = json!("prueba");
        prueba["resultado"] = Value::Null;
        aplicar_sanidad(&mut con, &json!({ "cuando": "c", "importacion_id": "i1", "anular_origen": "Excel",
            "productos": [producto("p1", "PRUEBA-BRUCELOSIS")], "eventos": [prueba, ev_sanidad("s2", "a1", "p1")] }), "eq").unwrap();
        let r = aplicar_resultados_pruebas(&mut con, &json!({ "cuando": "c2", "resultados": [{ "id": "s1", "resultado": "Positivo", "nota": "lab. SENASAG" }] }), "eq").unwrap();
        assert_eq!(r["cambiados"], 1);
        let f = filas(&con, "SELECT resultado, motivo, modificado_en FROM eventos_sanidad WHERE id = 's1'", []).unwrap();
        assert_eq!(f[0]["resultado"], "Positivo");
        assert_eq!(f[0]["motivo"], "lab. SENASAG");
        assert_eq!(f[0]["modificado_en"], "c2");
        assert!(aplicar_resultados_pruebas(&mut con, &json!({ "cuando": "c3", "resultados": [{ "id": "s2", "resultado": "Positivo" }] }), "eq").is_err(), "s2 no es una prueba");
        assert!(aplicar_resultados_pruebas(&mut con, &json!({ "cuando": "c3", "resultados": [{ "id": "s1", "resultado": "Quizás" }] }), "eq").is_err());
        aplicar_resultados_pruebas(&mut con, &json!({ "cuando": "c4", "resultados": [{ "id": "s1", "resultado": "" }] }), "eq").unwrap();
        assert!(filas(&con, "SELECT resultado FROM eventos_sanidad WHERE id = 's1'", []).unwrap()[0]["resultado"].is_null(), "vuelve a sin resultado");
        assert_eq!(contar(&con, "SELECT COUNT(*) FROM auditoria WHERE accion = 'resultados_pruebas'").unwrap(), 2);
    }

    #[test]
    fn nombre_y_ruta_de_los_excel_exportados() {
        assert_eq!(nombre_seguro("IATF N.º 8 · VACAS/VAQUILLAS: L.A. - 15-10-2026"), "IATF N.º 8 · VACAS-VAQUILLAS- L.A. - 15-10-2026.xlsx");
        assert_eq!(nombre_seguro("trabajo.xlsx"), "trabajo.xlsx");
        assert_eq!(nombre_seguro("..\\..\\otro.exe"), "..-..-otro.exe.xlsx", "nunca sale de la carpeta ni cambia de tipo");
        assert_eq!(nombre_seguro("  "), "exportado.xlsx");
        assert_eq!(nombre_seguro("CDS IA N.º 19.pdf"), "CDS IA N.º 19.pdf");
        assert_eq!(nombre_seguro("Resumen del hato.PNG"), "Resumen del hato.png");
        assert_eq!(nombre_seguro("virus.pdf.exe"), "virus.pdf.exe.xlsx");
        let dir = std::env::temp_dir().join(format!("ganadera-excel-{}-{}", std::process::id(), ahora_seg()));
        std::fs::create_dir_all(&dir).unwrap();
        assert_eq!(ruta_libre(&dir, "a.xlsx"), dir.join("a.xlsx"));
        std::fs::write(dir.join("a.xlsx"), b"x").unwrap();
        assert_eq!(ruta_libre(&dir, "a.xlsx"), dir.join("a (2).xlsx"), "no pisa un archivo que ya está");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn sello_para_archivos() {
        assert_eq!(sello("2026-10-14T09:30:05"), "2026-10-14-093005");
        assert_eq!(sello("2026-10-14T09:30:05.123Z"), "2026-10-14-093005");
    }
}

"""Convierte los libros de Excel a JSON (mismo formato que entrega src/importar/leerExcel.ts)
y guarda el resultado del importador de referencia v0.3 para comparar con el de TypeScript.

Uso:
    python3 -I exportar_json.py inventario.xlsx asocebu.xlsx carpeta_salida [prefijo]

Con los archivos reales del hato, la carpeta de salida debe quedar FUERA del repositorio:
los datos del hato no se suben a GitHub.
"""
import sys, json, datetime, runpy, os, tempfile
import openpyxl


def celda(v):
    if isinstance(v, datetime.datetime):
        return {'f': v.date().isoformat()}
    if isinstance(v, datetime.date):
        return {'f': v.isoformat()}
    if isinstance(v, datetime.time):
        return v.strftime('%H:%M:%S')
    if isinstance(v, float) and v.is_integer() and abs(v) < 1e15:
        return int(v)
    return v


def hoja(ws):
    filas = [list(r) for r in ws.iter_rows(min_row=1, min_col=1, values_only=True)]
    ancho = 0
    for r in filas:
        for j in range(len(r) - 1, -1, -1):
            if r[j] is not None:
                ancho = max(ancho, j + 1)
                break
    while filas and not any(v is not None for v in filas[-1]):
        filas.pop()
    return [[celda(v) for v in (r[:ancho] + [None] * (ancho - len(r[:ancho])))] for r in filas]


def libro(ruta, nombres):
    wb = openpyxl.load_workbook(ruta, read_only=True, data_only=True)
    return {n: hoja(wb[n]) for n in nombres if n in wb.sheetnames}


def main():
    inv, aso, out = sys.argv[1], sys.argv[2], sys.argv[3]
    pre = sys.argv[4] if len(sys.argv) > 4 else ''
    os.makedirs(out, exist_ok=True)
    escribir = lambda nombre, datos: json.dump(datos, open(os.path.join(out, pre + nombre), 'w', encoding='utf-8'), ensure_ascii=False, indent=None, default=str)
    escribir('inventario.json', libro(inv, ['INVENTARIO GENERAL', 'MUERTES-VENTAS']))
    escribir('asocebu.json', libro(aso, ['GIROLANDO', 'NELORE', 'GYR']))

    aqui = os.path.dirname(os.path.abspath(__file__))
    with tempfile.TemporaryDirectory() as tmp:
        sys.argv = ['importador_v03.py', inv, aso, os.path.join(tmp, 'informe.xlsx')]
        g = runpy.run_path(os.path.join(aqui, 'importador_v03.py'))
    esperado = {
        'hoy': g['HOY'].isoformat(),
        'columnas': g['cols_imp'],
        'animales': g['base_imp'],
        'cnt': dict(g['cnt']),
        'madres': dict(g['res_cnt']),
        'toros': [[g['nombre_toro'](k), n] for k, n in g['toros'].most_common()],
        'asocebu': {f'{a} · {b}': n for (a, b), n in g['resumen_aso'].items()},
        'asocebuSinAnimal': len(g['sin_animal']),
        'asocebuCambios': len([h for h in g['hojas'] if h[0] == '13 ASOCEBÚ manda'][0][4]),
        'fechasInvertidas': sum(len(a.get('swap', {})) for a in g['A']),
    }
    escribir('esperado.json', esperado)
    print('listo:', len(esperado['animales']), 'animales')


if __name__ == '__main__':
    main()

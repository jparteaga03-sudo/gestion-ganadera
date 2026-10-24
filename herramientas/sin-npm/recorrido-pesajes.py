# Recorrido de PESAJES con Playwright (Python) sobre la vista sin npm (construir-vista.sh), con una COPIA del Excel real
# fuera del repositorio. Uso: python3 -I recorrido-pesajes.py /carpeta/de/trabajo/  (con datos/inv-b.xlsx,
# datos/destetes.xlsx, vista/index.html y capturas/). Importa, pasa los pesos (con el archivo de destetes), recorre las
# pestañas, abre la hoja de pesos de un animal y la ficha, y saca capturas.
import sys, time
from playwright.sync_api import sync_playwright
B = sys.argv[1] if len(sys.argv) > 1 else '/tmp/'
INV = B + 'datos/inv-b.xlsx'
DES = B + 'datos/destetes.xlsx'
CAP = B + 'capturas/'
errores = []
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1366, 'height': 2400})
    pg.on('console', lambda m: errores.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errores.append('PAGEERROR ' + str(e)))
    pg.goto('file://' + B + 'vista/index.html')
    pg.get_by_role('button', name='Importar').first.click()
    pg.locator('input[type=file]').nth(0).set_input_files(INV)
    pg.get_by_role('button', name='Leer y revisar las columnas').click()
    pg.get_by_role('button', name='Las columnas están bien').click(timeout=120000)
    pg.get_by_role('button', name='Guardar').last.click(timeout=60000)
    pg.get_by_role('button', name='Ver los animales').wait_for(timeout=120000)
    t0 = time.time()
    pg.get_by_role('button', name='Inicio').first.click()
    pg.get_by_role('button', name='Pesajes').first.click()
    pg.get_by_text('Pasar los pesos de tu Excel').first.wait_for(timeout=60000)
    print('pasar listo en', round(time.time() - t0, 1), 's')
    print(pg.locator('.rejilla').first.inner_text().replace('\n', ' | '))
    pg.screenshot(path=CAP + 'p1-pasar.png', full_page=True)
    pg.locator('.caja-formulario input[type=file]').set_input_files(DES)
    pg.get_by_text('terneros encontrados').wait_for(timeout=60000)
    print(pg.locator('.caja-formulario').inner_text().replace('\n', ' | ')[:400])
    print(pg.locator('.rejilla').first.inner_text().replace('\n', ' | '))
    pg.screenshot(path=CAP + 'p2-pasar-destetes.png', full_page=True)
    # las columnas, lo que se guarda como y la fecha
    for f in pg.locator('.tabla-datos table').first.locator('tbody tr').all():
        c = f.locator('td').all_inner_texts()
        print('  ', c[0], '|', c[1].split('\n')[0][:34], '|', f.locator('select').input_value(), '|', c[3].replace('\n', ' ')[:48], '|', c[4].replace('\n', ' '))
    pg.get_by_role('button', name='Guardar los pesos en la app').click()
    pg.get_by_role('tab', name='Panel').wait_for(timeout=60000)
    print(pg.locator('.aviso').first.inner_text())
    pg.screenshot(path=CAP + 'p3-panel.png', full_page=True)
    print(pg.locator('.rejilla').first.inner_text().replace('\n', ' | '))
    for nombre, arch in [('Pesajes', 'p4-trabajos'), ('Día 0 · calificación', 'p5-dia0'), ('Hoja de pesos', 'p7-hoja')]:
        pg.get_by_role('tab', name=nombre).click()
        time.sleep(0.6)
        pg.screenshot(path=CAP + arch + '.png', full_page=True)
    pg.get_by_role('tab', name='Pesajes').click()
    sel = pg.locator('select[aria-label="Trabajo de pesaje"]')
    print('trabajos:', *sel.locator('option').all_inner_texts(), sep='\n  ')
    # hoja de pesos: una vaca del Día 0
    pg.get_by_role('tab', name='Día 0 · calificación').click()
    print(pg.locator('.resumen-trabajo').inner_text().replace('\n', ' | ')[:300])
    chip = pg.locator('table.tabla').nth(0).locator('tbody tr').first.locator('.chip-num').inner_text()
    pg.get_by_role('tab', name='Hoja de pesos').click()
    pg.get_by_placeholder('Buscar').fill(chip.strip()[-6:])
    time.sleep(0.6)
    pg.locator('.lista-animales button').first.click()
    time.sleep(0.4)
    print(pg.locator('.repro-hoja .tarjeta').nth(1).inner_text().replace('\n', ' | ')[:500])
    pg.screenshot(path=CAP + 'p8-hoja-vaca.png', full_page=True)
    # la ficha del animal en ANIMALES
    pg.get_by_role('button', name='Inicio').first.click()
    pg.get_by_role('button', name='Animales').first.click()
    pg.get_by_placeholder('Buscar: chip').first.fill(chip.strip()[-6:])
    time.sleep(0.8)
    pg.locator('.fila-p .num-fila').first.dblclick()
    time.sleep(0.6)
    sec = pg.locator('section', has=pg.locator('h3', has_text='Pesos y condición corporal'))
    print('ficha:', sec.inner_text().replace('\n', ' | ')[:300])
    pg.screenshot(path=CAP + 'p9-ficha.png', full_page=True)
    b.close()
print('errores:', errores[:10])

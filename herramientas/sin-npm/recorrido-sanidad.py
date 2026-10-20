# Recorrido de SANIDAD con Playwright (Python) sobre la vista sin npm (construir-vista.sh), con una COPIA del Excel real
# fuera del repositorio. Uso: python3 -I recorrido-sanidad.py /carpeta/de/trabajo/  (con datos/inv-b.xlsx,
# datos/asocebu.xlsx, vista/index.html y capturas/). Importa, pasa lo sanitario, recorre las pestañas y saca capturas.
import sys, time
from playwright.sync_api import sync_playwright
B = sys.argv[1] if len(sys.argv) > 1 else '/tmp/'  # carpeta con datos/inv-b.xlsx, datos/asocebu.xlsx, vista/ y capturas/
INV = B + 'datos/inv-b.xlsx'
ASO = B + 'datos/asocebu.xlsx'
CAP = B + 'capturas/'
errores = []
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1366, 'height': 2400})
    pg.on('console', lambda m: errores.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errores.append('PAGEERROR ' + str(e)))
    pg.goto('file://' + B + 'vista/index.html')
    pg.get_by_role('button', name='Importar').first.click()
    ins = pg.locator('input[type=file]')
    ins.nth(0).set_input_files(INV)
    ins.nth(1).set_input_files(ASO)
    pg.get_by_role('button', name='Leer y revisar las columnas').click()
    pg.get_by_role('button', name='Las columnas están bien').click(timeout=120000)
    pg.get_by_role('button', name='Guardar').last.click(timeout=60000)
    pg.get_by_role('button', name='Ver los animales').wait_for(timeout=120000)
    t0 = time.time()
    pg.get_by_role('button', name='Inicio').first.click()
    pg.get_by_role('button', name='Sanidad').first.click()
    pg.get_by_text('Pasar lo sanitario de tu Excel').first.wait_for(timeout=60000)
    print('pasar listo en', round(time.time() - t0, 1), 's')
    pg.screenshot(path=CAP + '1-pasar.png', full_page=True)
    pg.locator('.caja-formulario input[type=file]').set_input_files(INV)
    pg.get_by_text('terneros encontrados').wait_for(timeout=60000)
    # cuándo volver a aplicar: Ivermectina a los 90 días
    fila = pg.locator('tr', has=pg.locator('td.ident', has_text='CQ'))
    fila.locator('select[aria-label="¿Cuándo volver a aplicar?"]').select_option('90')
    fila2 = pg.locator('tr', has=pg.locator('td.ident', has_text='CH'))
    fila2.locator('select[aria-label="¿Cuándo volver a aplicar?"]').select_option('365')
    pg.screenshot(path=CAP + '2-pasar-terneros.png', full_page=True)
    print(pg.locator('.rejilla').first.inner_text().replace('\n', ' | '))
    pg.get_by_role('button', name='Guardar lo sanitario en la app').click()
    pg.get_by_role('tab', name='Panel').wait_for(timeout=60000)
    print(pg.locator('.aviso').first.inner_text())
    pg.screenshot(path=CAP + '3-panel.png', full_page=True)
    for nombre, arch in [('Trabajos sanitarios', '4-trabajos'), ('Refuerzos', '5-refuerzos'), ('Brucelosis', '6-brucelosis'), ('Tratamientos y retiro', '7-retiro'), ('Hoja de vida sanitaria', '9-hoja')]:
        pg.get_by_role('tab', name=nombre).click()
        time.sleep(0.6)
        pg.screenshot(path=CAP + arch + '.png', full_page=True)
    pg.get_by_role('tab', name='Productos').first.click()
    time.sleep(0.5)
    pg.screenshot(path=CAP + '8-productos.png', full_page=True)
    # hoja de vida: una positiva
    pg.get_by_role('tab', name='Brucelosis').click()
    chip = pg.locator('table.tabla').nth(0).locator('tbody tr').first.locator('.chip-num').inner_text()
    pg.get_by_role('tab', name='Hoja de vida sanitaria').click()
    pg.get_by_placeholder('Buscar').fill(chip.replace('Muerto','').strip()[-6:])
    time.sleep(0.6)
    pg.locator('.lista-animales button').first.click()
    time.sleep(0.4)
    pg.screenshot(path=CAP + '10-hoja-positiva.png', full_page=True)
    # trabajos: elegir el muestreo
    pg.get_by_role('tab', name='Trabajos sanitarios').click()
    sel = pg.locator('select[aria-label="Trabajo sanitario"]')
    opts = sel.locator('option').all_inner_texts()
    print('trabajos:', *opts, sep='\n  ')
    muestreo = [o for o in opts if o.startswith('Muestreo')][0]
    sel.select_option(label=muestreo)
    time.sleep(0.4)
    pg.screenshot(path=CAP + '11-muestreo.png', full_page=False)
    b.close()
print('errores:', errores[:10])

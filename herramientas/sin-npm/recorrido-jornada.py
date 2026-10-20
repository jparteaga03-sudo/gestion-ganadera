# Recorrido de JORNADA DE TRABAJO (la manga) con Playwright (Python) sobre la vista sin npm, con una COPIA del Excel
# real fuera del repositorio. Uso: python3 -I recorrido-jornada.py /carpeta/de/trabajo/  (con datos/inv-b.xlsx,
# vista/index.html y capturas/). Importa, pasa los pesos, crea una jornada Día 0, lee animales como lo haría el bastón
# (chip + Enter), califica con 1/2/3, carga peso (con el aviso del 15 %) y condición, «no trabajar», anula, mira el
# avance y comprueba que lo cargado quedó en PESAJES y en la ficha.
import sys, time
from playwright.sync_api import sync_playwright
B = sys.argv[1] if len(sys.argv) > 1 else '/tmp/'
INV = B + 'datos/inv-b.xlsx'
CAP = B + 'capturas/'
errores = []
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1366, 'height': 1800})
    pg.on('console', lambda m: errores.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errores.append('PAGEERROR ' + str(e)))
    pg.goto('file://' + B + 'vista/index.html')
    pg.get_by_role('button', name='Importar').first.click()
    pg.locator('input[type=file]').nth(0).set_input_files(INV)
    pg.get_by_role('button', name='Leer y revisar las columnas').click()
    pg.get_by_role('button', name='Las columnas están bien').click(timeout=120000)
    pg.get_by_role('button', name='Guardar').last.click(timeout=60000)
    pg.get_by_role('button', name='Ver los animales').wait_for(timeout=120000)
    # pesos del Excel, para que «último peso» tenga datos
    pg.locator('nav').get_by_role('button', name='Pesajes').click()
    pg.get_by_role('button', name='Guardar los pesos en la app').click(timeout=60000)
    pg.get_by_role('tab', name='Panel').wait_for(timeout=60000)
    # una vaca del lote L.A. VACIAS con peso, y su chip
    pg.get_by_role('tab', name='Día 0 · calificación').click()
    fila = pg.locator('table.tabla').nth(0).locator('tbody tr').first
    chip = fila.locator('.chip-num').inner_text().strip().replace('\n', '')
    chip2 = pg.locator('table.tabla').nth(0).locator('tbody tr').nth(1).locator('.chip-num').inner_text().strip().replace('\n', '')
    chip3 = pg.locator('table.tabla').nth(0).locator('tbody tr').nth(2).locator('.chip-num').inner_text().strip().replace('\n', '')
    print('vaca de prueba:', chip, '|', fila.locator('td').nth(5).inner_text())
    # JORNADA: nueva
    pg.locator('nav').get_by_role('button', name='Jornada').click()
    pg.get_by_role('button', name='Nueva jornada').click()
    pg.get_by_label('Qué se hace').select_option('Día 0')
    pg.locator('.lotes-elegir button', has_text='L.A. VACIAS').first.click()
    print('nueva:', pg.locator('.form-jornada .suave').nth(1).inner_text())
    pg.screenshot(path=CAP + 'j1-nueva.png', full_page=True)
    pg.get_by_role('button', name='Crear y abrir la manga').click()
    pg.locator('#lectura-manga').wait_for(timeout=30000)
    print('manga:', pg.locator('h1').first.inner_text(), '|', pg.locator('.manga-contadores').inner_text().replace('\n', ' '))
    # el bastón: chip + Enter
    pg.locator('#lectura-manga').fill(chip)
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.6)
    print('leída:', pg.locator('.ctx').inner_text().replace('\n', ' | ')[:400])
    print('avisos:', [t for t in pg.locator('.manga .aviso').all_inner_texts()])
    # calificación con la tecla 1 en la casilla de lectura
    pg.locator('#lectura-manga').fill('1')
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.5)
    assert 'on' in pg.locator('.calif-botones button.buena').get_attribute('class'), 'Buena marcada'
    # peso con 15 % de diferencia: pide confirmar con otro Enter
    peso = pg.get_by_label('Peso (kg)')
    peso.fill('999')
    peso.press('Enter')
    time.sleep(0.4)
    av = pg.locator('.manga .aviso.error').all_inner_texts()
    print('aviso 15 %:', av)
    peso.press('Enter')
    time.sleep(0.5)
    cc = pg.get_by_label('Condición corporal')
    cc.fill('3,5')
    cc.press('Enter')
    time.sleep(0.6)
    print('estado:', pg.locator('.estado-pasada').all_inner_texts())
    pg.screenshot(path=CAP + 'j2-manga-buena.png', full_page=True)
    # segundo animal por los 4 últimos números: regular + peso normal
    pg.locator('#lectura-manga').fill(chip[-4:])  # mismo animal: corrige la pasada
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.5)
    print('releída:', pg.locator('.estado-pasada').all_inner_texts())
    # un animal que no existe
    pg.locator('#lectura-manga').fill('999999999999999')
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.4)
    print('no existe:', pg.locator('.lectura .aviso').all_inner_texts())
    # otro animal real del lote (segunda fila del Día 0 del Excel), con calificación Mala → refugo; salimos y volvemos a la manga
    pg.get_by_role('button', name='Volver').first.click()
    pg.get_by_role('button', name='Abrir la manga').first.click()
    pg.locator('#lectura-manga').fill(chip2)
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.5)
    pg.locator('#lectura-manga').fill('3')
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.4)
    pg.locator('.chips-motivo button', has_text='Sin cuerpo lúteo').click()
    pg.get_by_role('button', name='Confirmar').click()
    time.sleep(0.5)
    print('refugo:', pg.locator('.estado-pasada').all_inner_texts())
    pg.get_by_label('Peso (kg)').fill('380')
    pg.get_by_label('Peso (kg)').press('Enter')
    time.sleep(0.5)
    # tercero: no trabajar (se escapó)
    pg.locator('#lectura-manga').fill(chip3)
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.5)
    pg.get_by_role('button', name='No trabajar…').click()
    pg.locator('.chips-motivo button', has_text='Se escapó').click()
    pg.get_by_role('button', name='Confirmar').click()
    time.sleep(0.5)
    print('escapó:', pg.locator('.manga .aviso.atencion').all_inner_texts()[:1])
    print('contadores:', pg.locator('.manga-contadores').inner_text().replace('\n', ' '))
    print('pasadas:', pg.locator('.pasadas-hoy').inner_text().replace('\n', ' | ')[:300])
    pg.screenshot(path=CAP + 'j3-manga-refugo.png', full_page=True)
    # avance
    pg.get_by_role('button', name='Avance').first.click()
    time.sleep(0.5)
    print('avance:', pg.locator('.rejilla').first.inner_text().replace('\n', ' | '))
    pg.screenshot(path=CAP + 'j4-avance.png', full_page=True)
    # anular la del que se escapó desde el avance
    pg.on('dialog', lambda d: d.accept())
    pg.locator('table.tabla').nth(1).locator('tbody tr').first.get_by_role('button', name='Anular').click()
    time.sleep(0.5)
    print('tras anular:', pg.locator('.rejilla').first.inner_text().replace('\n', ' | ')[:120])
    # PESAJES: la jornada aparece como trabajo y el último peso de la vaca es el de hoy
    pg.locator('nav').get_by_role('button', name='Pesajes').click()
    pg.get_by_role('tab', name='Pesajes').click()
    opts = pg.locator('select[aria-label="Trabajo de pesaje"]').locator('option').all_inner_texts()
    print('trabajos:', opts[0])
    pg.get_by_role('tab', name='Hoja de pesos').click()
    pg.get_by_placeholder('Buscar').fill(chip[-6:])
    time.sleep(0.5)
    pg.locator('.lista-animales button').first.click()
    time.sleep(0.4)
    print('hoja:', pg.locator('.repro-hoja .tarjeta').nth(1).inner_text().replace('\n', ' | ')[:420])
    pg.screenshot(path=CAP + 'j5-hoja.png', full_page=True)
    # JORNADA: lista con la jornada abierta y cerrar
    pg.locator('nav').get_by_role('button', name='Jornada').click()
    print('lista:', pg.locator('.tarjeta').first.inner_text().replace('\n', ' | ')[:300])
    pg.get_by_role('button', name='Cerrar').first.click()
    time.sleep(0.5)
    print('cerradas:', pg.locator('table.tabla').first.inner_text().replace('\n', ' | ')[:200])
    b.close()
print('errores:', errores[:10])

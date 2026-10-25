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
    pg.get_by_role('button', name='Inicio').first.click()
    pg.get_by_role('button', name='Pesajes').first.click()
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
    pg.get_by_role('button', name='Inicio').first.click()
    pg.get_by_role('button', name='Jornada de trabajo').first.click()
    pg.get_by_role('button', name='+ Nueva jornada').first.click()
    # TIPO DE TRABAJO (v0.9): jornada de un día con el trabajo Reproductivo › Día 0
    pg.locator('.elegir-clase .clases button', has_text='Reproductivo').first.click()
    pg.locator('.tipo-trabajo > .lotes-elegir button', has_text='L.A. VACIAS').first.click()
    print('nueva:', [t for t in pg.locator('.form-jornada .muted').all_inner_texts() if 'en lista' in t])
    pg.screenshot(path=CAP + 'j1-nueva.png', full_page=True)
    pg.get_by_role('button', name='Crear y abrir la manga').click()
    pg.locator('#lectura-manga').wait_for(timeout=30000)
    print('manga:', pg.locator('.barra-jornada .nombre').inner_text(), '|', pg.locator('.barra-jornada .hoy').inner_text().replace('\n', ' '))
    # el bastón: chip + Enter
    pg.locator('#lectura-manga').fill(chip)
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.6)
    print('leída:', pg.locator('.ctx').inner_text().replace('\n', ' | ')[:400])
    print('banda:', pg.locator('.banda-aviso').inner_text().replace('\n', ' | '))
    print('avisos:', [t for t in pg.locator('.atencion span').all_inner_texts()])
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
    av = pg.locator('.campo-aviso').all_inner_texts()
    print('aviso 15 %:', av)
    pg.get_by_role('button', name='Sí, el peso es correcto').click()
    time.sleep(0.5)
    cc = pg.get_by_label('Condición corporal')
    cc.fill('3,5')
    cc.press('Enter')
    time.sleep(0.6)
    print('estado:', pg.locator('.pie-trabajo .guardado').inner_text(), '|', pg.locator('.caja-pasada').inner_text().replace('\n', ' | ')[:160])
    pg.screenshot(path=CAP + 'j2-manga-buena.png', full_page=True)
    # segundo animal por los 4 últimos números: regular + peso normal
    pg.locator('#lectura-manga').fill(chip[-4:])  # mismo animal: corrige la pasada
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.5)
    print('releída:', pg.locator('.banda-aviso').inner_text().replace('\n', ' | '))
    # un animal que no existe
    pg.locator('#lectura-manga').fill('999999999999999')
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.4)
    print('no existe:', pg.locator('.banda-aviso').inner_text().replace('\n', ' | '))
    # otro animal real del lote (segunda fila del Día 0 del Excel), con calificación Mala → refugo; salimos y volvemos a la manga
    pg.locator('.subnav').get_by_role('button', name='Jornadas').click()
    pg.get_by_role('button', name='Abrir la manga').first.click()
    pg.locator('#lectura-manga').fill(chip2)
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.5)
    pg.locator('#lectura-manga').fill('3')
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.4)
    pg.locator('.chips-motivo button', has_text='Sin cuerpo lúteo').click()
    pg.get_by_role('button', name='Refugar').click()
    time.sleep(0.5)
    print('refugo:', pg.locator('.pie-trabajo .guardado').inner_text())
    pg.get_by_label('Peso (kg)').fill('380')
    pg.get_by_label('Peso (kg)').press('Enter')
    time.sleep(0.5)
    # tercero: no trabajar (se escapó)
    pg.locator('#lectura-manga').fill(chip3)
    pg.locator('#lectura-manga').press('Enter')
    time.sleep(0.5)
    pg.locator('.pie-trabajo .notrab').click()
    pg.locator('.chips-motivo button', has_text='Se escapó').click()
    pg.locator('.form-notrab .principal').click()
    time.sleep(0.5)
    print('escapó:', pg.locator('.trabajo-hoy .caja-pasada').inner_text().replace('\n', ' | ')[:120])
    print('contadores:', pg.locator('.barra-jornada .hoy').inner_text().replace('\n', ' '))
    pg.get_by_role('button', name='Pasaron hoy').click()
    time.sleep(0.4)
    print('pasaron:', pg.locator('.cajon .lista').inner_text().replace('\n', ' | ')[:300])
    pg.screenshot(path=CAP + 'j3-manga-refugo.png', full_page=True)
    pg.locator('.cajon .cerrar').click()
    # avance
    pg.locator('.subnav').get_by_role('button', name='Avance').click()
    time.sleep(0.5)
    print('avance:', pg.locator('.rejilla').first.inner_text().replace('\n', ' | '))
    pg.screenshot(path=CAP + 'j4-avance.png', full_page=True)
    # anular la del que se escapó desde el avance
    pg.on('dialog', lambda d: d.accept())
    pg.locator('table.tabla').nth(1).locator('tbody tr').first.get_by_role('button', name='Anular').click()
    time.sleep(0.5)
    print('tras anular:', pg.locator('.rejilla').first.inner_text().replace('\n', ' | ')[:120])
    # PESAJES: la jornada aparece como trabajo y el último peso de la vaca es el de hoy
    pg.get_by_role('button', name='Inicio').first.click()
    pg.get_by_role('button', name='Pesajes').first.click()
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
    # JORNADA: lista con la jornada abierta y terminar
    pg.get_by_role('button', name='Inicio').first.click()
    pg.get_by_role('button', name='Jornada de trabajo').first.click()
    pg.locator('.subnav').get_by_role('button', name='Jornadas').click()
    print('lista:', pg.locator('.panel').first.inner_text().replace('\n', ' | ')[:300])
    pg.get_by_role('button', name='Terminar').first.click()
    time.sleep(0.5)
    print('cerradas:', pg.locator('table.tabla').first.inner_text().replace('\n', ' | ')[:200])
    pg.screenshot(path=CAP + 'j6-jornadas.png', full_page=True)
    b.close()
print('errores:', errores[:10])

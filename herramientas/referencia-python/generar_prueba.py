"""Genera los libros de prueba con DATOS INVENTADOS (test/fixtures) y su resultado esperado.
Los códigos de registro llevan el prefijo PRB para que se note que no son de animales reales.

Tienen la misma forma que la base real (columnas, hojas, formatos de fecha) y cubren las reglas
del importador: chip perdido, sin chip, ternero repetido, HOLANDO, raza vacía, donantes, lote
DESCONOCIDO, fechas invertidas, parto atrasado, madres vivas/muertas/ambiguas, toros con alias,
bajas de MUERTES-VENTAS y el registro de ASOCEBÚ.

Uso: python3 -I generar_prueba.py   (escribe en test/fixtures)
"""
import os, sys, subprocess, datetime as dt
import openpyxl

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(AQUI, '..', '..', 'test', 'fixtures')
os.makedirs(SALIDA, exist_ok=True)
D = dt.datetime

# ---------------------------------------------------------------- inventario
ANCHO = 80
grupos = [None] * ANCHO
titulos = [None] * ANCHO
for i, t in {0: 'NUM', 1: 'EID', 2: 'LID', 3: 'N° TERNERO', 4: 'RGN', 5: 'RGD', 6: 'L.A.', 7: 'RAZA', 8: 'FECHA NAC.', 9: 'EDAD', 10: 'PESO NAC.',
             11: 'COLOR', 12: 'CATEGORÍA', 13: 'LOTE', 14: 'EID MADRE', 15: 'LID MADRE', 16: 'DONANTE', 17: 'PADRE', 18: 'ESTADO', 19: 'GÉNERO',
             20: 'NOTA', 21: 'FPP', 22: 'FECHA SERVICIO', 23: 'ESTADO REPRODUCTIVO', 24: 'PESO 05/10/26', 25: 'AFTOSA 12/08/26',
             26: 'BRUCELOSIS', 27: 'ECOGRAFÍA 20/09/26', 36: 'TORO IATF 1', 39: 'TORO IATF 2', 42: 'TORO IATF 3', 45: 'TORO FIV 1',
             48: 'TORO FIV 2', 51: 'TORO REPASO', 57: 'TORO 2025', 63: 'TORO 2024', 68: 'TORO 2023', 75: 'TORO 2022'}.items():
    titulos[i] = t
grupos[0] = 'IDENTIFICACIÓN'
grupos[8] = 'DATOS'
grupos[21] = 'REPRODUCCIÓN'
grupos[24] = 'PESAJE\n05/10/2026'
grupos[25] = 'SANIDAD'
grupos[36] = 'SERVICIOS'

CHIP = lambda n: '982000' + str(n).zfill(9)
# cada animal: dict columna -> valor
animales = [
    # 1 donante Nelore con chip, sexo vacío (→ Hembra), donante = Multípara
    {1: CHIP(1001), 2: '1-101', 4: 'PRBN-0019', 7: 'NELORE', 8: D(2019, 3, 4), 12: 'DONANTE', 13: 'DONANTES', 17: 'TSUNAMI', 18: 'ACTIVO', 23: 'VACIA', 24: 520},
    # 2 vaca Girolando en ordeño, arete ASOCEBÚ, preñada con parto atrasado
    {1: CHIP(1002), 2: '1-102', 4: '9001A', 7: 'GIROLANDO', 8: D(2020, 5, 6), 12: 'MULTIPARA', 13: 'LECHERIA', 17: 'CURRY SEX', 18: 'ENPRODUCCIÓN',
     19: 'HEMBRA', 21: D(2026, 8, 30), 22: D(2025, 11, 20), 23: 'PREÑADA IATF', 24: 480, 25: '12/08/2026', 36: 'MAGNUS MAXIMA'},
    # 3 ternero 0297 sin chip, madre por chip (viva)
    {3: '0297', 7: 'GIROLANDO', 8: D(2026, 3, 1), 12: 'LACTANTE', 13: 'LACTANTES LECHERIA', 14: CHIP(1002), 17: 'CURRY', 18: 'ACTIVO', 19: 'MACHO', 24: 95},
    # 4 ternero 297 repetido (error de registro en campo)
    {3: 297, 7: 'GIROLANDO', 8: D(2026, 3, 2), 12: 'LACTANTE', 13: 'LACTANTES LECHERIA', 18: 'ACTIVO', 19: 'HEMBRA', 24: 90},
    # 5 chip perdido (solo arete con 4 números) y HOLANDO
    {1: '0575', 2: '2-206', 7: 'HOLANDO', 8: D(2021, 1, 9), 12: 'MULTIPARA', 13: 'LECHERIA', 18: 'ENPRODUCCIÓN', 19: 'HEMBRA', 23: 'VACIA',
     25: D(2026, 12, 8)},  # fecha de aftosa invertida: 08/12 → 12/08
    # 6 raza vacía, lote DESCONOCIDO: paradero por confirmar
    {1: CHIP(1006), 2: '3-301', 8: D(2018, 7, 7), 12: 'DESCONOCIDO', 13: 'DESCONOCIDO', 18: 'ACTIVO', 19: 'HEMBRA', 25: D(2026, 8, 12), 27: 'NO ASISTIO'},
    # 7 ternero 188: figura en MUERTES-VENTAS → muerto
    {3: '188', 7: 'NELORE', 8: D(2026, 1, 15), 12: 'LACTANTE', 13: 'LOTE MATERNIDAD (AL PARIR)', 18: 'ACTIVO', 19: 'MACHO'},
    # 8 toro del hato
    {1: CHIP(1008), 2: '9-900', 5: 'PRBD-0450', 7: 'NELORE MOCHO', 8: D(2017, 2, 2), 12: 'TORO', 13: 'TOROS Y TORILLOS', 17: 'EL CRIADOR', 18: 'ACTIVO', 19: 'MACHO'},
    # 9 y 10 dos vacas con el mismo lomo (la madre del 11 queda sin enlazar)
    {1: CHIP(1009), 2: '4-444', 7: 'NELORE', 8: D(2019, 9, 9), 12: 'MULTIPARA', 13: 'COMERCIALES IATF', 18: 'ACTIVO', 19: 'HEMBRA', 23: 'PREÑADA IATF',
     22: D(2026, 2, 23), 21: D(2026, 12, 3), 39: 'PEAKALTAMAYO', 42: 'BASTOLOMEU'},
    {1: CHIP(1010), 2: '4-444', 7: 'NELORE', 8: D(2018, 9, 9), 12: 'PRIMIPARA', 13: 'COMERCIALES IATF', 18: 'ACTIVO', 19: 'HEMBRA', 23: 'VACIA', 39: 'MAYO'},
    {3: '0311', 7: 'NELORE', 8: D(2026, 4, 4), 12: 'LACTANTE', 13: 'LOTE MATERNIDAD (AL PARIR)', 15: '4-444', 18: 'ACTIVO', 19: 'HEMBRA'},
    # 12 receptora con madre por lomo muerta (MUERTES-VENTAS)
    {1: CHIP(1012), 2: '5-512', 7: 'CRIOLLA', 8: D(2019, 1, 1), 12: 'MULTIPARA', 13: 'COMERCIALES RECEPTORAS FIV', 15: '7-777', 18: 'ACTIVO', 19: 'HEMBRA',
     23: 'PREÑADA FIV', 45: 'COROMANDEL FIV'},
    # 13 torillo sin chip, solo lomo
    {2: '6-613', 7: 'NELORE', 8: D(2025, 2, 2), 12: 'TORILLO', 13: 'TOROS Y TORILLOS', 18: 'ACTIVO', 19: 'MACHO', 24: 310},
    # 14 ternera Girolando sin N.º de ternero: ASOCEBÚ la reconoce por los últimos 4 del chip (0808)
    {1: CHIP(30808), 7: 'GIROLANDO', 8: D(2025, 4, 22), 12: 'DESTETE', 13: 'DESTETES', 16: 'PRBD-900', 18: 'ACTIVO', 19: 'HEMBRA'},
    # 15 ternera Girolando 26 (ASOCEBÚ: PRBL-0125, arete 9003-A, GH 1/2)
    {3: 26, 7: 'GIROLANDO', 8: D(2026, 2, 28), 12: 'LACTANTE', 13: 'LACTANTES LECHERIA', 14: '1002', 18: 'ACTIVO', 19: 'HEMBRA'},
    # 16 ternero Nelore 12 (ASOCEBÚ: PRBN-0020)
    {3: '12', 4: 'PRBN-0019', 7: 'NELORE', 8: D(2026, 1, 30), 12: 'LACTANTE', 13: 'LOTE MATERNIDAD (AL PARIR)', 14: CHIP(9999), 18: 'ACTIVO', 19: 'HEMBRA'},
    # 17 ternero 200 Criolla (el 200 de la hoja GYR es otro animal)
    {3: '200', 7: 'CRIOLLA', 8: D(2026, 4, 25), 12: 'DESTETE', 13: 'DESTETES', 18: 'ACTIVO', 19: 'MACHO', 24: 150},
    # 18 vaquilla con L.A., en brucelosis (+)
    {1: CHIP(1018), 2: '8-818', 6: 'AF-1234', 7: 'NELORE', 8: D(2023, 6, 6), 12: 'NULIPARA', 13: 'LOTE BRUCELOSIS (+)', 18: 'ACTIVO', 19: 'HEMBRA', 26: 'POSITIVO'},
    # 19 raza escrita CRILLA
    {1: CHIP(1019), 7: 'CRILLA', 8: D(2020, 1, 1), 12: 'MULTIPARA', 13: 'L.A. VACIAS', 18: 'ACTIVO', 19: 'HEMBRA', 17: 'DELTA EAO/IVA', 24: 'PENDIENTE'},
]

wb = openpyxl.Workbook()
ws = wb.active
ws.title = 'INVENTARIO GENERAL'
ws.append(grupos)
ws.append(titulos)
formatos = ['dd/mm/yyyy', 'd/m/yyyy', 'dd/mm/yyyy;@', 'dd-mmm-yy']
for n, a in enumerate(animales, start=1):
    fila = [None] * ANCHO
    fila[0] = n
    for c, v in a.items():
        fila[c] = v
    ws.append(fila)
    for c, v in a.items():
        if isinstance(v, dt.datetime):
            ws.cell(row=ws.max_row, column=c + 1).number_format = formatos[(n + c) % len(formatos)]
ws.append([None] * ANCHO)  # fila vacía al final: se ignora

mv = wb.create_sheet('MUERTES-VENTAS')
mv.append(['N°', 'EID', 'LID', 'RG', 'N° TERNERO', 'RAZA', 'CATEGORÍA', 'EDAD', 'TIPO', 'CAUSA', 'FECHA'])
mv.append([1, None, None, None, '188', 'NELORE', 'LACTANTE', None, 'MUERTE', 'Diarrea', D(2026, 9, 20)])
mv.append([2, CHIP(9999), '4-999', None, None, 'NELORE', 'MULTIPARA', None, 'MUERTE', 'Parto', D(2026, 2, 1)])
mv.append([3, None, '7-777', None, None, 'CRIOLLA', 'MULTIPARA', None, 'VENTA', None, '15/03/2025'])
mv.append([4, None, None, 'PRBD-900', None, 'GIROLANDO', 'DONANTE', None, 'MUERTE', 'Vejez', D(2025, 7, 7)])
mv.cell(row=2, column=11).number_format = 'dd/mm/yyyy'
mv.cell(row=3, column=11).number_format = 'dd/mm/yyyy'
mv.cell(row=5, column=11).number_format = 'dd/mm/yyyy'
otra = wb.create_sheet('PESAJES')  # hoja que el importador no usa
otra.append(['EID', 'PESO'])
wb.save(os.path.join(SALIDA, 'inventario-prueba.xlsx'))

# ---------------------------------------------------------------- ASOCEBÚ
wa = openpyxl.Workbook()
g = wa.active
g.title = 'GIROLANDO'
g.append(['N° TERNERO', 'ESTADO DE REGISTRO', 'N° REIL ', 'CDN N°', 'UBICACIÓN', 'RAZA', 'SEXO', 'TATUAJE', 'NACIMIENTO', 'PADRE', 'RGN PADRE', 'RECEPTORA',
          'RGN MADRE\nDONANTE', 'FIV N°', 'EVALUACIÓN INDIVIDUAL DE TERNERO (ASOCEBU)', 'PROPORCIÓN\nRACIAL', 'TOMA DE MUESTRA \nDE ADN', 'ARETE ASOCEBU\n(A)', 'FECHA DE REGISTRO'])
g.append(['0808', 'REGISTRADO', 'PRBL-045', 5, 'PREÑADAS Y PARIDAS', 'GIROLANDO', 'HEMBRA', 'SI', '21/03/2025', 'CURRY SEX', '01HO00000', 246, 'PRBD-900', 'FIV-1',
          'APROBADO', 'GH 3/4', 'SI', '9002-A', 'Junio 3, 2026'])
g.append([26, 'REGISTRADO', 'PRBL-0125', 8, 'PREÑADAS Y PARIDAS', 'GIROLANDO', 'HEMBRA', 'SI', '29/02/2026', 'CURRY', '01HO00000', 131, 'PRBM-31', 'FIV N°4',
          'APROBADO', 'GH 1/2', 'SI', '9003-A', 'Julio 7, 2026'])
g.append(['173', 'MUERTO', 'PRBL-0130', 9, 'LECHERÍA', 'GIROLANDO', 'MACHO', None, '02/05/2026', 'CURRY', None, 140, 'PRBM-31', 'FIV N°4', None, 'GH 1/2'])
g.append([None] * 19)
n = wa.create_sheet('NELORE')
n.append(['N° TERNERO', 'CHECK DE REGISTRO', 'N° REI ', 'CDN N°', 'UBICACIÓN', 'RAZA', 'SEXO', 'TATUAJE', 'NACIMIENTO', 'PADRE', 'RECEPTORA', 'MADRE',
          'RGN MADRE', 'FIV N°', 'EVALUACIÓN INDIVIDUAL DE TERNERO (ASOCEBU)', 'PROPORCIÓN\nRACIAL', 'TOMA DE MUESTRA \nDE ADN', 'FECHA DE REGISTRO'])
n.append(['12', 'REGISTRADO', 'PRBN-0020', 9, 'PREÑADAS Y PARIDAS', 'NELORE', 'HEMBRA', 'SI', '29/1/2026', 'TSUNAMI', '011', 'PRBM-745', 'PRBM-745', 'FIV N°3',
          'DESCARTE. DESCRIADO.', 'PO', 'SI', 'Julio 7, 2026'])
y = wa.create_sheet('GYR')
y.append(['N° TERNERO', 'CHECK DE REGISTRO', None, 'N° REILY', 'UBICACIÓN', 'RAZA', 'SEXO', 'TATUAJE', 'NACIMIENTO', 'PADRE', 'RECEPTORA', 'MADRE',
          'RGN MADRE', 'FIV N°', 'EVALUACIÓN INDIVIDUAL DE TERNERO (ASOCEBU)', 'PROPORCIÓN\nRACIAL', 'TOMA DE MUESTRA \nDE ADN', 'FECHA DE REGISTRO'])
y.append(['200', 'MUERTO', None, 'PRBG-02', 'LECHERÍA', 'GYR', 'MACHO', None, '24/4/2026', 'METANO', 54, 'PRBM-2156', 'FIV N°5'])
wa.save(os.path.join(SALIDA, 'asocebu-prueba.xlsx'))

# ---------------------------------------------------------------- JSON y resultado esperado
subprocess.run([sys.executable, '-I', os.path.join(AQUI, 'exportar_json.py'), os.path.join(SALIDA, 'inventario-prueba.xlsx'),
                os.path.join(SALIDA, 'asocebu-prueba.xlsx'), SALIDA, 'prueba-'], check=True)
print('libros de prueba listos en', os.path.normpath(SALIDA))

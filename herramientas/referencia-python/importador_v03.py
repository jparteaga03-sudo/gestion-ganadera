"""Importador v0.3 · lee INVENTARIO GENERAL y el registro de ASOCEBÚ y arma el informe de problemas.
Uso: python3 -I importador_v03.py inventario.xlsx asocebu.xlsx salida.xlsx
No modifica los archivos de entrada.
"""
import sys, re, datetime, collections
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

HOY = datetime.date(2026, 10, 13)
INV, ASO, OUT = sys.argv[1], sys.argv[2], sys.argv[3]

# ---------------------------------------------------------------- utilidades
def s(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    x = str(v).strip()
    # Regla del 13/10/2026: donde diga HOLANDO se usa Holstein
    return re.sub(r'(?i)\bholand[oa]\b', lambda m: 'HOLSTEIN' if m.group(0).isupper() else 'Holstein', x)

def eid_norm(v):
    return re.sub(r'\s', '', s(v))

def lomo_norm(v):
    x = s(v).upper()
    return '' if x in ('', '0', '0-000') else x

def num_norm(v):
    """Número de ternero: sin ceros a la izquierda."""
    x = s(v).upper().replace('T-', '')
    if re.fullmatch(r'\d+', x):
        return str(int(x))
    return x

def reg_norm(v):
    """ABC-045 = ABC-0045 = abc 45."""
    x = re.sub(r'\s', '', s(v).upper())
    m = re.fullmatch(r'([A-Z]+)-?0*(\d+)', x)
    return f'{m.group(1)}-{m.group(2)}' if m else x

def to_date(v):
    if isinstance(v, datetime.datetime):
        return v.date()
    if isinstance(v, datetime.date):
        return v
    x = s(v)
    m = re.fullmatch(r'(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})', x)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if y < 100:
            y += 2000
        try:
            return datetime.date(y, mo, d)
        except ValueError:
            return None
    return None

def fmt(d):
    return d.strftime('%d/%m/%Y') if d else ''

RAZAS = {
    'NELORE': ('Nelore', ''), 'NELORE MOCHO': ('Nelore', 'mocho (automático)'),
    'GIROLANDO': ('Girolando', ''), 'GYR': ('Gyr', ''), 'HOLSTEIN': ('Holstein', ''),
    'CRIOLLA': ('Criolla', ''), 'CRIOLLA DE GYR': ('Criolla de Gyr', ''),
    'CRIOLLA DE GIROLANDO': ('Criolla de Girolando', ''),
    'CRILLA': ('Criolla', 'corrección de escritura (automática)'),
    'CRIOLLA GIROLANDO': ('Criolla de Girolando', 'unificar con «Criolla de Girolando» (automático)'),
    'CRIOLLA DE HOLSTEIN': ('Criolla de Holstein', ''),
    'PENDIENTE': ('Pendiente', ''), '': ('Pendiente', 'vacía'),
}

# ---------------------------------------------------------------- inventario
wb = openpyxl.load_workbook(INV, read_only=True, data_only=True)
ws = wb['INVENTARIO GENERAL']
rows = list(ws.iter_rows(values_only=True))
G, H = rows[0], rows[1]
A = []  # animales
for idx, r in enumerate(rows[2:], start=3):
    if not any(v not in (None, '') for v in r[:20]):
        continue
    A.append({
        'fila': idx, 'r': r, 'num': s(r[0]), 'eid': eid_norm(r[1]), 'lomo': lomo_norm(r[2]), 'lomo_txt': s(r[2]),
        'ternero': num_norm(r[3]), 'ternero_txt': s(r[3]), 'rgn': s(r[4]), 'rgd': s(r[5]), 'la': s(r[6]),
        'raza': s(r[7]).upper(), 'nac': r[8], 'cat': s(r[12]).upper(), 'lote': s(r[13]).upper(),
        'madre_eid': s(r[14]), 'madre_lomo': s(r[15]), 'donante': s(r[16]), 'padre': s(r[17]),
        'estado': s(r[18]).upper(), 'sexo': s(r[19]).upper(), 'nota': s(r[20]), 'fpp': r[21], 'serv': r[22],
        'repro': s(r[23]).upper().replace(' ', ''),
    })
for a in A:
    # Chip perdido: solo queda el arete visual con los últimos 4 números del chip
    a['eid4'] = a['eid'] if re.fullmatch(r'\d{4}', a['eid']) else ''
    a['raza_orig'] = str(a['r'][7]).strip() if a['r'][7] is not None else ''
    a['raza_app'] = RAZAS.get(a['raza'], (a['raza'].title(), ''))[0]

def ident(a):
    p = []
    if a['eid4']:
        p.append('arete del chip …' + a['eid4'] + ' (chip perdido)')
    elif a['eid']:
        p.append('chip ' + a['eid'])
    if a['lomo']:
        p.append('lomo ' + a['lomo'])
    if a['ternero']:
        p.append('ternero ' + a['ternero_txt'])
    return ' · '.join(p) or 'sin identificación'

by_eid = {a['eid']: a for a in A if len(a['eid']) == 15}
by_last4 = collections.defaultdict(list)
for a in A:
    if len(a['eid']) == 15:
        by_last4[a['eid'][-4:]].append(a)
    elif a['eid4']:
        by_last4[a['eid4']].append(a)
by_lomo = collections.defaultdict(list)
for a in A:
    if a['lomo']:
        by_lomo[a['lomo']].append(a)
by_ter = collections.defaultdict(list)
for a in A:
    if a['ternero']:
        by_ter[a['ternero']].append(a)
by_reg = collections.defaultdict(list)
for a in A:
    for k in ('rgn', 'rgd', 'la'):
        if a[k] and not re.fullmatch(r'\d+-?A', a[k].upper().replace(' ', '')):
            by_reg[reg_norm(a[k])].append(a)
by_areteA = collections.defaultdict(list)
for a in A:
    x = a['rgn'].upper().replace(' ', '')
    if re.fullmatch(r'\d+-?A', x):
        by_areteA[re.sub(r'-?A$', '', x)].append(a)

base_cols = ['Fila en tu Excel', 'NUM', 'Chip (EID)', 'Lomo', 'N.º ternero', 'Raza', 'Categoría', 'Lote']
def base(a):
    return [a['fila'], a['num'], a['eid'], a['lomo_txt'], a['ternero_txt'], s(a['r'][7]), s(a['r'][12]), s(a['r'][13])]

hojas = []  # (nombre, descripción, accion_requerida, columnas, filas, col_decision)

# 1 · chip perdido: se identifican por los 4 números del arete (informativo)
f = []
for a in A:
    if not a['eid'] or len(a['eid']) == 15:
        continue
    if a['eid4']:
        otros = [x for x in by_last4.get(a['eid4'], []) if x is not a] + [x for x in by_lomo.get(a['eid4'], []) if x is not a]
        al = 'Solo este animal' if not otros else f'{len(otros) + 1} animales (la app muestra la lista para elegir): ' + ' · '.join(ident(x) for x in otros[:3])
        f.append(base(a) + ['Chip perdido: queda el arete con los últimos 4 números', a['eid4'], al])
    else:
        f.append(base(a) + [f'Chip con {len(a["eid"])} dígitos: formato raro', a['eid'], 'Revisar el número'])
hojas.append(('1 Chip perdido (4 números)', 'Animales que perdieron el chip y solo conservan el arete físico con los últimos 4 números. La app los identifica y los busca por esos 4 números (en la manga, en Animales y en el inicio). Cuando se les coloque un chip nuevo, se corrige la ficha.',
              'Nada: es informativo.', base_cols + ['Situación', 'Se busca por', 'Al buscar esos 4 números aparecen'], f, False))

# 2 · sin chip: se identifican por N.º de ternero o lomo (informativo)
f = []
for a in A:
    if a['eid']:
        continue
    por = 'N.º de ternero ' + a['ternero_txt'] if a['ternero'] else ('lomo (LID) ' + a['lomo'] if a['lomo'] else '')
    cat = a['cat'].title() if a['cat'] else 'Sin categoría'
    if not por:
        f.append(base(a) + [cat + ' sin ninguna identificación', 'Revisar: no tiene chip, lomo ni N.º de ternero'])
    else:
        f.append(base(a) + [cat + ' sin chip', 'Se identifica por ' + por])
f.sort(key=lambda x: (not x[9].startswith('Revisar'), x[6] or '', x[4] or ''))
hojas.append(('2 Sin chip', 'Animales sin chip. La mayoría de los destetes y torillos no llevan chip: la app los identifica con lo que tengan, su N.º de ternero o su lomo (LID). Solo hay que revisar los que no tienen ninguna identificación.',
              'Nada, salvo las filas «Revisar» si las hubiera.', base_cols + ['Situación', 'Cómo lo identifica la app'], f, False))

# 3 · ternero repetido
f = []
for t, l in by_ter.items():
    if len(l) > 1:
        for a in l:
            f.append(base(a) + [f'El N.º de ternero {t} aparece {len(l)} veces (error de registro en campo)', 'Se importan los dos tal cual, cada uno con una alerta roja que no se borra hasta corregir el número', ''])
hojas.append(('3 Ternero repetido', 'Error de registro en campo: dos animales con el mismo N.º de ternero. Se mantienen así y cada uno lleva la alerta «N.º de ternero repetido», que sigue hasta que corrijas el número de uno de ellos con «Corregir ficha». Al buscar ese número, la app muestra los dos para elegir.',
              'Nada por ahora; cuando sepas el número correcto, escríbelo (opcional).', base_cols + ['Situación', 'Qué hace la app', 'N.º correcto (opcional, cuando se sepa)'], f, True))

# 4 · razas: correcciones automáticas (vacía → Pendiente, HOLANDO → Holstein, grafías)
f = []
for a in A:
    rz = a['raza']
    if rz in RAZAS and not RAZAS[rz][1] and a['raza_orig'].upper() == rz:
        continue
    if rz in RAZAS:
        f.append(base(a) + [a['raza_orig'] or '(vacía)', RAZAS[rz][0] + (' + mocho' if rz == 'NELORE MOCHO' else ''), 'Automático'])
    else:
        f.append(base(a) + [a['raza_orig'], 'Pendiente', 'Raza desconocida: queda «Pendiente» hasta definirla'])
hojas.append(('4 Razas corregidas', 'Razas que la app corrige sola: vacía → Pendiente, HOLANDO → Holstein, CRILLA → Criolla, NELORE MOCHO → Nelore + mocho. «Pendiente» se puede filtrar en Animales y se corrige en la ficha cuando se sepa.',
              'Nada: es informativo.', base_cols + ['Cómo estaba', 'Cómo queda en la app', 'Nota'], f, False))


# =====================================================================
# v0.3 · decisiones del 13/10/2026 aplicadas (grupos 5 a 13) y base lista para importar
# =====================================================================
def fecha_de_titulo(t):
    m = re.search(r'(\d{1,2})/(\d{1,2})/(\d{2})(\d{0,2})', s(t))
    if not m:
        return None
    y = int(m.group(3)) + 2000 if len(m.group(4)) != 2 else int(m.group(3) + m.group(4))
    try:
        return datetime.date(y, int(m.group(2)), int(m.group(1)))
    except ValueError:
        return None

# --- MUERTES-VENTAS (se usa para bajas y para buscar madres)
mv = wb['MUERTES-VENTAS']
D = []
for idx, r in enumerate(list(mv.iter_rows(values_only=True))[1:], start=2):
    r = list(r)[:12]
    if not any(v not in (None, '') for v in r[:11]):
        continue
    D.append({'fila': idx, 'eid': eid_norm(r[1]), 'lomo': lomo_norm(r[2]), 'rg': s(r[3]), 'ternero': num_norm(r[4]), 'raza': s(r[5]), 'cat': s(r[6]).upper(),
              'tipo': s(r[8]).upper(), 'causa': s(r[9]), 'fecha': fmt(r[10].date()) if isinstance(r[10], datetime.datetime) else s(r[10])})
def muerta_txt(d):
    p = [('chip ' + d['eid']) if d['eid'] else '', ('lomo ' + d['lomo']) if d['lomo'] else '', d['rg']]
    return ' · '.join(x for x in p if x) + f' ({d["tipo"].lower() or "baja"} {d["fecha"]}, MUERTES-VENTAS fila {d["fila"]})'

# --- 9 · fechas invertidas: aprobadas (se calculan primero porque las usan preñez y «última vez»)
f = []
grupo = ''
for i in range(8, len(H)):
    if G[i]:
        grupo = s(G[i])
    vals = [(a, a['r'][i]) for a in A if i < len(a['r']) and a['r'][i] not in (None, '')]
    textos = [to_date(v) for _, v in vals if isinstance(v, str) and to_date(v)]
    fechas = [(a, v) for a, v in vals if isinstance(v, datetime.datetime)]
    if not fechas:
        continue
    ref = sorted(textos) or [d for d in [fecha_de_titulo(H[i])] if d]
    lo = (ref[0] - datetime.timedelta(days=20)) if ref else None
    hi = (ref[-1] + datetime.timedelta(days=20)) if ref else None
    inv = []
    for a, v in fechas:
        d = v.date()
        sw = None
        if d.day <= 12:
            try:
                sw = datetime.date(d.year, d.day, d.month)
            except ValueError:
                sw = None
        fuera = lo and not (lo <= d <= hi)
        if i == 21:
            # Parto probable: una fecha futura es normal. Solo se invierte si la fecha intercambiada cuadra con servicio + 283 días.
            sv = to_date(a['r'][22])
            esp = sv + datetime.timedelta(days=283) if sv else None
            if sw and sw != d and esp and abs((sw - esp).days) + 5 < abs((d - esp).days):
                inv.append((a, d, sw))
            continue
        if sw and sw != d and ((lo and fuera and lo <= sw <= hi) or (d > HOY and sw <= HOY)):
            inv.append((a, d, sw))
    for a, d, sw in inv:
        a.setdefault('swap', {})[i] = sw
    if inv:
        ej = inv[0]
        f.append([get_column_letter(i + 1), s(H[i]).replace('\n', ' '), grupo.replace('\n', ' '), len(vals), len(inv),
                  f'Fila {ej[0]["fila"]}: figuraba {fmt(ej[1])}, queda {fmt(ej[2])}', 'Sí: día y mes intercambiados'])
hojas.append(('9 Fechas invertidas', 'Columnas donde Excel guardó fechas con el día y el mes al revés: se intercambian el día y el mes de cada fecha detectada. La columna de parto probable NO estaba invertida (por ejemplo 03/12/2026 = servicio 23/02/2026 + 283 días): fue un error del informe anterior y no se toca.',
              'Nada: corrección aplicada.', ['Columna', 'Título', 'Trabajo', 'Celdas con dato', 'Fechas corregidas', 'Ejemplo', 'Aplicado'], f, False))

def fecha_celda(a, i):
    if i in a.get('swap', {}):
        return a['swap'][i]
    v = a['r'][i] if i < len(a['r']) else None
    if isinstance(v, datetime.datetime):
        return v.date()
    return to_date(v)

# --- última vez con un trabajo registrado (para el lote DESCONOCIDO)
fechas_col = {i: fecha_de_titulo(H[i]) for i in range(24, len(H))}
for a in A:
    ult = None
    for i in range(24, min(len(H), len(a['r']))):
        v = a['r'][i]
        if v in (None, '') or s(v).upper() in ('NO', 'SIN ASISTENCIAS', 'PENDIENTE', 'NO ASISTIO', 'NO ASISTIÓ'):
            continue
        d = fecha_celda(a, i) if isinstance(v, (datetime.datetime, str)) and fecha_celda(a, i) else fechas_col.get(i)
        if d and d <= HOY and (not ult or d > ult):
            ult = d
    a['ult'] = ult

# --- 5 · registros: los de formato propio (como REM-A-9) se importan tal cual
f = []
la_pref = {'AF': 'Nelore', 'AE': 'Nelore', 'CM': 'Nelore (mocho)', 'GR': 'Gyr', 'GH': 'Girolando'}
raza_base = lambda rz: RAZAS.get(rz, ('', ''))[0]
for a in A:
    rgn, rgd, la = a['rgn'].upper().replace(' ', ''), a['rgd'].upper().replace(' ', ''), a['la'].upper().replace(' ', '')
    probs = []
    esA = bool(re.fullmatch(r'\d+-?A', rgn))
    if esA and raza_base(a['raza']) != 'Girolando':
        probs.append(f'Arete ASOCEBÚ {a["rgn"]} en una raza que no es Girolando')
    if rgn and rgd and not esA and reg_norm(rgn) != reg_norm(rgd):
        probs.append(f'RGN {a["rgn"]} y RGD {a["rgd"]} son distintos')
    if la and (rgd or (rgn and not esA)):
        probs.append(f'Tiene L.A. {a["la"]} y también registro tradicional')
    if la:
        p = re.match(r'[A-Z]+', la)
        p = p.group(0) if p else ''
        esperado = la_pref.get(p)
        if esperado and esperado.split(' ')[0] != raza_base(a['raza']):
            probs.append(f'L.A. {a["la"]} es de {esperado} y la raza es {s(a["r"][7]) or "vacía"}')
    raros = [v for v in (a['rgn'], a['rgd'], a['la']) if v and not re.fullmatch(r'[A-Z]+-[A-Z]?\d+|\d+-?A|\d+-?ASOCRALE', v.upper().replace(' ', ''))]
    if raros:
        probs.append('Formato propio (' + ', '.join(sorted(set(raros))) + ')')
    for p in probs:
        f.append(base(a) + [a['rgn'], a['rgd'], a['la'], p, 'Se importa tal cual'])
hojas.append(('5 Registros con formato propio', 'Registros con una forma distinta a la habitual (por ejemplo REM-A-9). Son así: se importan tal cual, sin marcarlos.',
              'Nada.', base_cols + ['RGN', 'RGD', 'L.A.', 'Qué tiene', 'Cómo se importa'], f, False))

# --- 6 · categoría: donantes = Multípara; sexo vacío de una primípara = Hembra
CAT = {'PRIMIPARA': 'Primípara', 'MULTIPARA': 'Multípara', 'NULIPARA': 'Nulípara', 'DESTETE': 'Destete', 'LACTANTE': 'Lactante', 'TORO': 'Toro', 'TORILLO': 'Torillo', 'DONANTE': 'Multípara', 'DESCONOCIDO': 'Por definir', '': 'Por definir'}
f = []
for a in A:
    a['cat_app'] = CAT.get(a['cat'], a['cat'].title())
    a['sexo_app'] = 'Hembra' if a['sexo'] == 'HEMBRA' else ('Macho' if a['sexo'] == 'MACHO' else '')
    if not a['sexo_app'] and a['cat'] in ('PRIMIPARA', 'MULTIPARA', 'NULIPARA', 'DONANTE'):
        a['sexo_app'] = 'Hembra'
        f.append(base(a) + ['Sexo vacío', 'Hembra (es ' + a['cat_app'].lower() + ')'])
    if a['cat'] == 'DONANTE':
        f.append(base(a) + ['Donante', 'Multípara + función Donante (si alguna es primípara, se ajusta en la manga)'])
    elif a['cat'] in ('DESCONOCIDO', ''):
        f.append(base(a) + ['Categoría desconocida', 'Por definir: está en el lote DESCONOCIDO (se define cuando aparezca)'])
hojas.append(('6 Categorías aplicadas', 'Todas las donantes quedan como Multípara con la función «Donante»; si alguna es primípara, la ajustas en la manga. Las de categoría desconocida están en el lote DESCONOCIDO y quedan «Por definir».',
              'Nada.', base_cols + ['Qué tenía', 'Cómo queda'], f, False))

# --- 7 · lote DESCONOCIDO = animales que no vienen hace mucho
bajas_por = {}
for d in D:
    hall = []
    if len(d['eid']) == 15 and d['eid'] in by_eid:
        hall = [by_eid[d['eid']]]
    elif d['ternero'] and d['ternero'] in by_ter:
        hall = by_ter[d['ternero']]
    elif d['rg'] and reg_norm(d['rg']) in by_reg:
        hall = by_reg[reg_norm(d['rg'])]
    for a in hall:
        if a['estado'] in ('ACTIVO', 'ENPRODUCCIÓN'):
            bajas_por[id(a)] = d
f = []
for a in sorted([a for a in A if a['lote'] in ('DESCONOCIDO', '')], key=lambda x: x['ult'] or datetime.date(1900, 1, 1)):
    d = bajas_por.get(id(a))
    f.append(base(a) + [fmt(a['ult']) if a['ult'] else 'sin trabajos registrados', f'Sí: {d["tipo"].lower()} (fila {d["fila"]})' if d else 'No',
                        'Se registra como muerto' if d else 'Alerta «Paradero por confirmar»: si murió o se vendió se da de baja; si aparece, pasa a su tropa'])
hojas.append(('7 Lote DESCONOCIDO', 'Animales que no vienen hace mucho tiempo (usabas el lote DESCONOCIDO para marcarlos). Se importan en ese lote con la alerta «Paradero por confirmar»; la última fecha con un trabajo registrado ayuda a decidir. Solo el ternero 188 figura en MUERTES-VENTAS.',
              'Nada por ahora.', base_cols + ['Último trabajo registrado', '¿Figura en MUERTES-VENTAS?', 'Qué hace la app'], f, False))

# --- 8 · preñez: se mantiene como está (con las fechas de parto ya corregidas)
f = []
for a in A:
    pr = 'PREÑ' in a['repro']
    fpp, sv = fecha_celda(a, 21), fecha_celda(a, 22)
    a['fpp_ok'], a['serv_ok'] = fpp, sv
    p = []
    if pr and not sv:
        p.append('Preñada sin fecha de servicio')
    if pr and not fpp:
        p.append('Preñada sin fecha probable de parto')
    if fpp and sv and abs((fpp - sv).days - 283) > 3:
        p.append(f'Entre el servicio ({fmt(sv)}) y el parto probable ({fmt(fpp)}) hay {(fpp - sv).days} días, no 283')
    if pr and fpp and (HOY - fpp).days > 15:
        p.append(f'Parto probable vencido hace {(HOY - fpp).days} días')
    if (fpp or sv) and not pr and a['repro']:
        p.append(f'Tiene fechas de preñez y el estado dice «{s(a["r"][23])}»')
    for x in p:
        f.append(base(a) + [s(a['r'][23]), fmt(sv), fmt(fpp), x, 'Se mantiene así; se actualiza con las revisiones y los nacimientos'])
hojas.append(('8 Preñez como está', 'Preñeces incompletas o que no cuadran: se importan como están y se van aclarando con los diagnósticos y los nacimientos que se registren. Los partos vencidos aparecen como «Parto atrasado». Las fechas de parto probable estaban bien y no se tocan.',
              'Nada.', base_cols + ['Estado reproductivo', 'Fecha servicio', 'Parto probable', 'Incógnita', 'Qué hace la app'], f, False))

# --- 10 · madres: se buscan también entre las muertas; si no aparecen, se ignora
d_eid = {d['eid']: d for d in D if len(d['eid']) == 15}
d_lomo = collections.defaultdict(list)
for d in D:
    if d['lomo']:
        d_lomo[d['lomo']].append(d)
d_reg = collections.defaultdict(list)
for d in D:
    for x in re.split(r'[/,]', d['rg']):
        x = x.strip().upper().replace(' ', '')
        if x:
            d_reg[re.sub(r'-?A$', '', x) if re.fullmatch(r'\d+-?A', x) else reg_norm(x)].append(d)
adulta = lambda x: x['sexo'] == 'HEMBRA' and x['cat'] not in ('LACTANTE', 'DESTETE')
f = []
res_cnt = collections.Counter()
for a in A:
    a['madre_txt'], a['donante_txt'] = '', a['donante']
    me, ml = a['madre_eid'], a['madre_lomo']
    if me or ml:
        res, como, dato = '', '', me or ml
        e = eid_norm(me)
        if len(e) == 15:
            como = 'Madre por chip'
            res = ('viva', by_eid[e]) if e in by_eid else (('muerta', d_eid[e]) if e in d_eid else ('', None))
        elif len(e) == 4:
            como = 'Madre por últimos 4 del chip'
            c = [x for x in by_last4.get(e, []) if adulta(x)] or by_last4.get(e, [])
            res = ('viva', c[0]) if len(c) == 1 else ('', None)
        elif ml:
            como = 'Madre por lomo'
            c = by_lomo.get(lomo_norm(ml), [])
            c2 = [x for x in c if adulta(x)]
            if len(c) == 1:
                res = ('viva', c[0])
            elif len(c2) == 1:
                res = ('viva-unica', c2[0])
            elif not c and len(d_lomo.get(lomo_norm(ml), [])) == 1:
                res = ('muerta', d_lomo[lomo_norm(ml)][0])
            else:
                res = ('', None)
        else:
            como, res = 'Madre por chip', ('', None)
        tipo, obj = res
        if tipo in ('viva', 'viva-unica'):
            a['madre_txt'] = ident(obj)
        elif tipo == 'muerta':
            a['madre_txt'] = 'muerta · ' + muerta_txt(obj)
        res_cnt[tipo or 'sin'] += 1
        if tipo != 'viva' or (como == 'Madre por lomo' and len(by_lomo.get(lomo_norm(ml), [])) != 1):
            if tipo == 'viva-unica':
                txt = 'Enlazada: única hembra adulta con ese lomo → ' + ident(obj)
            elif tipo == 'muerta':
                txt = 'Enlazada a una madre muerta: ' + muerta_txt(obj)
            elif tipo == 'viva':
                txt = 'Enlazada: ' + ident(obj)
            elif como == 'Madre por lomo' and len(by_lomo.get(lomo_norm(ml), [])) > 1:
                n_l = len(by_lomo.get(lomo_norm(ml), []))
                a['madre_txt'] = 'lomo ' + lomo_norm(ml) + f' (hay {n_l} vacas con ese lomo: sin enlazar)'
                txt = f'Sin enlazar: {n_l} vacas con ese lomo (queda anotado el lomo; se ignora)'
            else:
                txt = 'Sin madre enlazada (error de registro: se ignora)'
            f.append(base(a) + [como, dato, txt])
    if a['donante']:
        k = reg_norm(a['donante'])
        x = a['donante'].upper().replace(' ', '')
        kk = re.sub(r'-?A$', '', x) if re.fullmatch(r'\d+-?A', x) else k
        hallada = by_reg.get(k) or (by_areteA.get(kk) if re.fullmatch(r'\d+-?A', x) else None)
        if not hallada:
            dm = d_reg.get(kk, [])
            if dm:
                a['donante_txt'] = a['donante'] + ' (muerta · MUERTES-VENTAS fila ' + str(dm[0]['fila']) + ')'
                f.append(base(a) + ['Madre donante', a['donante'], 'Enlazada a una donante muerta: ' + muerta_txt(dm[0])])
            else:
                f.append(base(a) + ['Madre donante', a['donante'], 'Donante sin ficha en la base: queda solo su registro (externa o error de registro)'])
hojas.append(('10 Madres', 'Madres que no estaban claras: se buscaron también entre las muertas de MUERTES-VENTAS. Cuando el lomo se repite, se enlaza la única hembra adulta con ese lomo. Si no aparece ni allí, fue un error de registro y se ignora (la cría queda sin madre enlazada).',
              'Nada.', base_cols + ['Cómo figura la madre', 'Dato escrito', 'Resultado'], f, False))

# --- 11 · toros: grupos aprobados + Magnus Maxima = Magnus, PeakAltaMayo = Mayo
ALIAS = {'MAGNUSMAXIMA': 'MAGNUS', 'PEAKALTAMAYO': 'MAYO', 'BASTOLOMEU': 'BARTOLOMEU'}
def toro_key(parte):
    k = re.sub(r'[^A-Z0-9]', '', parte.upper().replace('Ñ', 'N'))
    k = re.sub(r'^(EL|MR)', '', k)
    k = re.sub(r'(SEX|FIV|TOL)$', '', k) if len(k) > 6 else k
    return ALIAS.get(k, k)
toros = collections.Counter()
ejemplos = collections.defaultdict(set)
cols_toro = [17, 36, 39, 42, 45, 48, 51, 57, 63, 68, 75]
for a in A:
    for i in cols_toro:
        v = s(a['r'][i])
        if v and v not in ('✔',):
            for parte in re.split(r'/', v):
                k = toro_key(parte)
                if k and k not in ('PENDIENTE', 'DESCONOCIDO', 'NN'):
                    toros[k] += 1
                    ejemplos[k].add(parte.strip())
SIGLAS = {'EAO', 'ANP', 'FIV', 'TOL', 'TE', 'SEX'}
def nombre_toro(k):
    con_esp = sorted([e for e in ejemplos[k] if ' ' in e.strip()], key=len, reverse=True)
    base_n = con_esp[0] if con_esp else k
    pal = []
    for w in re.split(r'\s+', base_n.replace('MR.', '').strip()):
        wu = w.upper()
        pal.append(wu if wu in SIGLAS else (w.lower() if wu in ('DA', 'DE', 'DO') else w.capitalize()))
    return ' '.join(pal)
f = [[nombre_toro(k), ' · '.join(sorted(ejemplos[k])), n, '', '', ''] for k, n in toros.most_common()]
hojas.append(('11 Catálogo de toros', 'Cada grupo es un solo toro en el catálogo. Aprobaste los grupos; además, MAGNUSMAXIMA se unió con Magnus, PeakAltaMayo con Mayo y BASTOLOMEU con Bartolomeu. La raza, el RGD y si es semen o toro del hato se completan en el catálogo de la app.',
              'Nada.', ['Nombre en el catálogo', 'Cómo aparece escrito', 'Veces', 'Raza', 'RGD', 'Semen o toro del hato'], f, False))

# --- 12 · bajas: el ternero 188 se registra como muerto
f = []
for a in A:
    d = bajas_por.get(id(a))
    if d:
        a['estado_app'] = 'Muerto' if 'MUERT' in d['tipo'] else ('Vendido' if 'VEND' in d['tipo'] else 'Baja')
        a['baja_txt'] = f'{d["tipo"].lower()} · causa {d["causa"].lower() or "sin dato"} · fecha {d["fecha"].lower() or "sin dato"}'
        f.append(base(a) + [d['tipo'], d['causa'], d['fecha'], f'Fila {d["fila"]} de MUERTES-VENTAS', a['estado_app'] + ' (confirmado el 13/10/2026)'])
hojas.append(('12 Bajas confirmadas', 'Animales anotados en MUERTES-VENTAS que seguían activos en el inventario. Confirmaste que el ternero 188 murió.',
              'Nada.', base_cols + ['Muerte, venta o descarte', 'Causa', 'Fecha', 'Dónde figura la baja', 'Cómo queda'], f, False))

# --- 13 · ASOCEBÚ manda
wa = openpyxl.load_workbook(ASO, data_only=True)
MUERTOS_CONFIRMADOS = {('GIROLANDO', '173'), ('GIROLANDO', '43')}  # confirmados por el dueño el 13/10/2026
f, sin_animal, otros_dif = [], [], []
resumen_aso = collections.Counter()
for hoja, col_reg, col_eval, col_A, col_prop in (('GIROLANDO', 2, 14, 17, 15), ('NELORE', 2, 14, None, 15), ('GYR', 3, 14, None, 15)):
    w = wa[hoja]
    for idx, r in enumerate(w.iter_rows(min_row=2, values_only=True), start=2):
        if not any(v not in (None, '') for v in r):
            continue
        ter, reg = num_norm(r[0]), s(r[col_reg])
        if hoja == 'GYR' and not re.match(r'[A-Z]', reg.upper()):
            reg = s(r[3])
        ev = s(r[col_eval]).upper()
        estado = 'Aprobado' if ev.startswith('APROBADO') else ('Descarte' if 'DESCARTE' in ev else ('Pendiente' if ev else 'Sin evaluación'))
        muerto = any('MUERT' in s(r[j]).upper() for j in (1, 4))
        confirmado = (hoja, num_norm(r[0])) in MUERTOS_CONFIRMADOS
        muerto = muerto or confirmado
        resumen_aso[(hoja.title(), 'Muerto' if muerto else estado)] += 1
        aret = s(r[col_A]).upper().replace(' ', '') if col_A is not None else ''
        cand, por = by_ter.get(ter, []), 'N.º de ternero'
        otro = [x for x in cand if x['raza_app'] not in (hoja.title(), 'Pendiente')]
        cand = [x for x in cand if x['raza_app'] in (hoja.title(), 'Pendiente')]
        if not cand and reg:
            cand, por = by_reg.get(reg_norm(reg), []), 'registro'
        if not cand and aret:
            cand, por = by_areteA.get(re.sub(r'-?A$', '', aret), []), 'arete -A'
        if not cand and re.fullmatch(r'\d{1,4}', s(r[0])):
            sx = 'HEMBRA' if 'HEMBRA' in s(r[6]).upper() else ('MACHO' if 'MACHO' in s(r[6]).upper() else '')
            c4 = [x for x in by_last4.get(s(r[0]).zfill(4), []) if x['raza_app'] in (hoja.title(), 'Pendiente') and (not sx or x['sexo'] == sx)]
            if len(c4) == 1:
                cand, por = c4, 'últimos 4 del chip'
        if not cand:
            nota = ''
            if otro:
                x = otro[0]
                otros_dif.append((s(r[0]), hoja.title(), x))
                nota = f'El ternero {x["ternero_txt"]} del inventario es otro animal ({x["raza_app"]}, {x["sexo_app"].lower() or "sin sexo"}' + (f', último trabajo {fmt(x["ult"])}' if x['ult'] else '') + '): sigue activo'
            if confirmado:
                nota = 'Muerto (confirmado el 13/10/2026)'
            sin_animal.append([hoja.title(), idx, s(r[0]), reg, s(r[4]), 'Muerto' if muerto else estado, s(r[col_eval]) or '—', nota])
            continue
        a = cand[0]
        a['aso'] = {'registro': reg, 'arete': aret, 'estado': estado, 'muerto': muerto, 'prop': s(r[col_prop]).upper(), 'hoja': hoja.title(), 'ternero': s(r[0])}
        cambios = []
        if not a['ternero']:
            cambios.append(f'N.º de ternero: vacío → {s(r[0])}' + (f' (coincide con los últimos 4 del chip {a["eid"]})' if a['eid'].endswith(s(r[0]).zfill(4)) else ' (del registro de ASOCEBÚ)'))
        regs_inv = {reg_norm(a['rgn']), reg_norm(a['rgd'])}
        if reg and reg_norm(reg) not in regs_inv:
            cambios.append(f'Registro: {a["rgd"] or a["rgn"] or "vacío"} → {reg}')
        xi = re.sub(r'-?A$', '', a['rgn'].upper().replace(' ', '')) if re.fullmatch(r'\d+-?A', a['rgn'].upper().replace(' ', '')) else ''
        if aret and re.sub(r'-?A$', '', aret) != xi:
            cambios.append(f'Arete ASOCEBÚ: {a["rgn"] or "vacío"} → {aret}')
        if muerto and a['estado'] in ('ACTIVO', 'ENPRODUCCIÓN'):
            a['estado_app'] = 'Muerto'
            a['baja_txt'] = 'muerto según el registro de ASOCEBÚ (' + hoja.title() + ', fila ' + str(idx) + ')'
            cambios.append('Estado: activo → muerto (figura MUERTO en ASOCEBÚ)')
        for cmb in cambios:
            f.append([hoja.title(), idx, s(r[0]), reg, s(r[4]), ident(a) + f' (fila {a["fila"]}, por {por})', cmb])
hojas.append(('13 ASOCEBÚ manda', 'Donde el inventario y el registro de terneros de ASOCEBÚ no coinciden, vale lo de ASOCEBÚ (registro, arete -A y muertes). Un ternero se une con el del inventario por su número, su registro, su arete -A o los últimos 4 números del chip, siempre que coincida la raza: el 200 de la hoja GYR (Gyr, muerto) no es el 200 del inventario (Criolla, macho, trabajado el 05/10/2026), que sigue activo.',
              'Nada.', ['Hoja ASOCEBÚ', 'Fila', 'N.º ternero', 'Registro', 'Ubicación', 'Animal en el inventario', 'Cambio aplicado'], f, False))
hojas.append(('14 ASOCEBÚ sin animal', 'Terneros del registro de ASOCEBÚ que no aparecen en el inventario ni por N.º de ternero, ni por registro, ni por arete -A, ni por los últimos 4 números del chip. Todos están muertos (los terneros 173 y 43, confirmados el 13/10/2026): quedan en el módulo ASOCEBÚ como muertos, sin animal en la base. El 200 de la hoja GYR no es el 200 del inventario.',
              'Nada.', ['Hoja ASOCEBÚ', 'Fila', 'N.º ternero', 'Registro', 'Ubicación', 'Estado en ASOCEBÚ', 'Evaluación', 'Nota'], sin_animal, False))

# --- base lista para importar
MAPA_RES = {'Aprobado': 'Aceptado', 'Descarte': 'Rechazado', 'Pendiente': 'Pendiente', 'Sin evaluación': 'Pendiente'}
REPRO = {'VACIA': 'Vacía', 'PREÑADAIATF': 'Preñada (IATF)', 'PREÑADAFIV': 'Preñada (FIV)', '': '—'}
base_imp = []
cnt = collections.Counter()
for a in A:
    lote = s(a['r'][13]).upper() or 'DESCONOCIDO'
    estado = a.get('estado_app') or 'Activo'
    aso = a.get('aso') or {}
    rgn_u, rgd_u = a['rgn'].upper().replace(' ', ''), a['rgd'].upper().replace(' ', '')
    areteA = aso.get('arete') or (a['rgn'].upper().replace(' ', '') if re.fullmatch(r'\d+-?A', rgn_u) else '')
    if areteA and not areteA.endswith('-A'):
        areteA = re.sub(r'A$', '-A', areteA)
    num = aso.get('registro') or (a['rgd'] or (a['rgn'] if not re.fullmatch(r'\d+-?A', rgn_u) else ''))
    if a['la']:
        tipo, num = 'L.A.', a['la']
    elif num and 'ASOCRALE' in num.upper().replace(' ', ''):
        tipo = 'Holstein (ASOCRALE)'
    elif num:
        tipo = 'Tradicional'
    else:
        tipo = 'Sin registro'
    grado = ''
    if a['raza_app'] == 'Girolando' and re.match(r'GH\s*\d/\d', aso.get('prop', '')):
        grado = aso['prop'].replace('GH', '').strip()
    fun = []
    adulta_h = a['sexo_app'] == 'Hembra' and a['cat_app'] in ('Nulípara', 'Primípara', 'Multípara')
    if a['cat'] == 'DONANTE':
        fun.append('Donante')
    if lote == 'LECHERIA':  # ESTADO ya no marca el ordeño (24/10/2026)
        fun.append('Ordeño')
    if 'RECEPTORAS' in lote:
        fun.append('Receptora')
    if a['cat'] == 'TORO':
        fun.append('Reproductor')
    if a['cat'] == 'TORILLO' or 'BRUCELOSIS' in lote:
        fun.append('Engorde')
    if adulta_h and 'RECEPTORAS' not in lote and 'BRUCELOSIS' not in lote and lote != 'DESCONOCIDO':
        fun.append('Vientre')
    al = []
    if a['ternero'] and len(by_ter.get(a['ternero'], [])) > 1:
        al.append('N.º de ternero repetido (sigue hasta corregirlo)')
    if lote == 'DESCONOCIDO' and estado == 'Activo':
        al.append('Paradero por confirmar' + (' · último trabajo ' + fmt(a['ult']) if a['ult'] else ''))
    if a['raza_app'] == 'Pendiente':
        al.append('Raza pendiente')
    if 'PREÑ' in a['repro'] and a['fpp_ok'] and a['fpp_ok'] < HOY:
        al.append('Parto atrasado')
    if estado != 'Activo':
        al.append(estado + ': ' + a.get('baja_txt', ''))
    if a['eid4']:
        prin = 'arete del chip …' + a['eid4']
    elif len(a['eid']) == 15:
        prin = 'chip ' + a['eid']
    elif a['ternero']:
        prin = 'ternero ' + a['ternero_txt']
    elif a['lomo']:
        prin = 'lomo ' + a['lomo']
    else:
        prin = 'sin identificación'
    padre = s(a['r'][17])
    padre_cat = nombre_toro(toro_key(padre)) if padre and toro_key(padre) in toros else padre
    cnt[estado] += 1
    for x in fun:
        cnt['fun ' + x] += 1
    base_imp.append([a['fila'], prin, a['eid'] if len(a['eid']) == 15 else '', a['eid4'], a['lomo'], a['ternero_txt'] or aso.get('ternero', ''), a['raza_app'], 'sí' if a['raza'] == 'NELORE MOCHO' else '', grado, a['sexo_app'], a['cat_app'],
                     ' · '.join(fun), lote, estado, tipo, num, MAPA_RES.get(aso.get('estado', ''), '') if aso else '', areteA, a['madre_txt'], a['donante_txt'], padre_cat,
                     REPRO.get(a['repro'], s(a['r'][23])), fmt(a['serv_ok']), fmt(a['fpp_ok']), fmt(a['ult']) if a['ult'] else '', ' · '.join(al)])
cols_imp = ['Fila en tu Excel', 'Identificación principal', 'Chip (EID)', 'Arete del chip perdido', 'Lomo (LID)', 'N.º ternero', 'Raza', 'Mocho', 'Grado de sangre', 'Sexo', 'Categoría', 'Funciones', 'Lote', 'Estado',
            'Tipo de registro', 'N.º de registro', 'RGN según ASOCEBÚ', 'Arete -A', 'Madre (enlazada)', 'Madre donante', 'Padre (catálogo)', 'Estado reproductivo', 'Fecha de servicio', 'Parto probable', 'Último trabajo registrado', 'Alertas al importar']

# --- trabajos que pasarán a eventos (informativo)
trab = []
grupo = ''
for i in range(24, len(H)):
    if G[i]:
        grupo = s(G[i]).replace('\n', ' ')
    n = sum(1 for a in A if i < len(a['r']) and a['r'][i] not in (None, ''))
    if n:
        d = fecha_de_titulo(H[i])
        trab.append([grupo, s(H[i]).replace('\n', ' '), fmt(d) if d else 'de la celda o a confirmar', n])

hojas.sort(key=lambda h: int(h[0].split(' ')[0]))
DECISION = {
    '1 Chip perdido (4 números)': ('Se identifican y se buscan por esos 4 números', 'Resuelto'),
    '2 Sin chip': ('Destetes y torillos se identifican por N.º de ternero o lomo', 'Resuelto'),
    '3 Ternero repetido': ('Se mantiene así, con alerta hasta corregirlo', 'Resuelto'),
    '4 Razas corregidas': ('HOLANDO = Holstein; raza vacía = Pendiente', 'Resuelto'),
    '5 Registros con formato propio': ('Son así: no hay nada que cambiar', 'Resuelto'),
    '6 Categorías aplicadas': ('Todas las donantes = Multípara; las primíparas se ajustan en la manga', 'Resuelto'),
    '7 Lote DESCONOCIDO': ('Son animales que no vienen hace mucho: se mantienen, con alerta', 'Resuelto'),
    '8 Preñez como está': ('Las incógnitas se mantienen hasta que las revisiones y los nacimientos las aclaren', 'Resuelto'),
    '9 Fechas invertidas': ('Intercambiar día y mes en todas las fechas detectadas', 'Resuelto en 3 columnas; la de parto probable estaba bien (error del informe anterior)'),
    '10 Madres': ('Buscar también entre las muertas; si no aparecen, se ignora', 'Resuelto'),
    '11 Catálogo de toros': ('Grupos correctos; Magnus Maxima = Magnus, PeakAltaMayo = Mayo, Bastolomeu = Bartolomeu', 'Resuelto'),
    '12 Bajas confirmadas': ('Registrar el ternero 188 como muerto', 'Resuelto'),
    '13 ASOCEBÚ manda': ('Los registros correctos son los de ASOCEBÚ', 'Resuelto'),
    '14 ASOCEBÚ sin animal': ('Los terneros 173 y 43 están muertos', 'Resuelto: todos muertos, quedan en ASOCEBÚ'),
}

# ---------------------------------------------------------------- escribir el libro
lotes = collections.Counter(row[12] for row in base_imp)
razas = collections.Counter(row[6] for row in base_imp)
F = 'Arial'
th = Side(style='thin', color='C3CBC7')
BORDE = Border(left=th, right=th, top=th, bottom=th)
CAB = PatternFill('solid', fgColor='17251F')
AMA = PatternFill('solid', fgColor='FFF2B3')
VER = PatternFill('solid', fgColor='DCEFE5')
out = openpyxl.Workbook()
R = out.active
R.title = 'Resumen'
R['A1'] = 'Informe de importación v3 · tus decisiones aplicadas'
R['A1'].font = Font(name=F, size=16, bold=True)
R['A2'] = f'Archivos leídos: INVENTARIO GENERAL ({len(A)} animales), MUERTES-VENTAS y REGISTRO DE TERNEROS - ASOCEBÚ. Fecha: {fmt(HOY)}. Tus archivos no se modificaron.'
R['A3'] = 'Todas las respuestas del 13/10/2026 están aplicadas. La pestaña «Base lista para importar» muestra cada animal como quedará en la app; las pestañas numeradas muestran qué se hizo en cada grupo.'
R['A4'] = 'Corrección: la columna de parto probable NO estaba invertida (03/12/2026 = servicio 23/02/2026 + 283 días), así que no se toca; las otras 3 columnas sí se corrigen. Además, el ternero 200 de la hoja GYR (muerto) no es el 200 del inventario (Criolla, vivo): no se mezclan.'
for c in ('A2', 'A3', 'A4'):
    R[c].font = Font(name=F, size=11)
    R[c].alignment = Alignment(wrap_text=True, vertical='top')
R['A4'].fill = AMA
R.merge_cells('A2:E2'); R.merge_cells('A3:E3'); R.merge_cells('A4:E4')
for rr in (2, 3, 4):
    R.row_dimensions[rr].height = 32
fila = 6
for j, t in enumerate(['Grupo', 'Qué es', 'Tu decisión (13/10/2026)', 'Casos', 'Estado']):
    c = R.cell(row=fila, column=j + 1, value=t)
    c.font = Font(name=F, bold=True, color='FFFFFF'); c.fill = CAB; c.border = BORDE
    c.alignment = Alignment(wrap_text=True, vertical='center')
for nombre, desc, accion, cols, filas, _ in hojas:
    fila += 1
    dec, est = DECISION[nombre]
    vals = [nombre, desc, dec, f"=COUNTA('{nombre}'!A3:A10000)", est]
    for j, v in enumerate(vals):
        c = R.cell(row=fila, column=j + 1, value=v)
        c.font = Font(name=F, size=10); c.border = BORDE
        c.alignment = Alignment(wrap_text=True, vertical='top')
    R.cell(row=fila, column=5).fill = VER if est == 'Resuelto' else AMA
    R.cell(row=fila, column=1).hyperlink = f"#'{nombre}'!A1"
    R.cell(row=fila, column=1).font = Font(name=F, size=10, color='1F4E9A', underline='single')
fila += 2
R.cell(row=fila, column=1, value='Cómo quedará tu hato en la app').font = Font(name=F, size=13, bold=True)
fila += 1
datos_hato = [('Animales importados', "=COUNTA('Base lista para importar'!A3:A10000)"), ('Activos', cnt['Activo']), ('Muertos (ternero 188)', cnt['Muerto']),
              ('Con chip de 15 dígitos', sum(1 for a in A if len(a['eid']) == 15)), ('Chip perdido: se buscan por los 4 números', sum(1 for a in A if a['eid4'])), ('Sin chip: por N.º de ternero o lomo', sum(1 for a in A if not a['eid'])),
              ('Función Donante', cnt['fun Donante']), ('Función Ordeño', cnt['fun Ordeño']), ('Función Receptora', cnt['fun Receptora']), ('Función Vientre', cnt['fun Vientre']), ('Función Reproductor', cnt['fun Reproductor']), ('Función Engorde', cnt['fun Engorde']),
              ('Crías con la madre enlazada', res_cnt['viva'] + res_cnt['viva-unica'] + res_cnt['muerta']), ('Crías sin madre enlazada (lomo repetido o error de registro: se ignora)', res_cnt['sin']), ('Toros en el catálogo', len(toros))]
for t, v in datos_hato:
    R.cell(row=fila, column=1, value=t).font = Font(name=F, size=10)
    R.cell(row=fila, column=4, value=v).font = Font(name=F, size=10)
    fila += 1
fila += 1
R.cell(row=fila, column=1, value='Por raza').font = Font(name=F, size=11, bold=True)
R.cell(row=fila, column=3, value='Por lote').font = Font(name=F, size=11, bold=True)
fila += 1
f0 = fila
for k, v in razas.most_common():
    R.cell(row=fila, column=1, value=k).font = Font(name=F, size=10)
    R.cell(row=fila, column=2, value=v).font = Font(name=F, size=10)
    fila += 1
fl = f0
for k, v in lotes.most_common():
    R.cell(row=fl, column=3, value=k).font = Font(name=F, size=10)
    R.cell(row=fl, column=4, value=v).font = Font(name=F, size=10)
    fl += 1
fila = max(fila, fl) + 1
R.cell(row=fila, column=1, value='Registro de terneros de ASOCEBÚ').font = Font(name=F, size=11, bold=True)
fila += 1
for (rz, est), n in sorted(resumen_aso.items()):
    R.cell(row=fila, column=1, value=f'{rz} · {est}').font = Font(name=F, size=10)
    R.cell(row=fila, column=2, value=n).font = Font(name=F, size=10)
    fila += 1
for col, w in zip('ABCDE', (32, 62, 44, 10, 26)):
    R.column_dimensions[col].width = w
R.freeze_panes = 'A7'

def hoja_tabla(nombre, titulo, cols, filas, amarilla=False):
    W = out.create_sheet(nombre[:31])
    W['A1'] = titulo
    W['A1'].font = Font(name=F, size=11, bold=True)
    W['A1'].alignment = Alignment(wrap_text=True, vertical='top')
    W.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max(4, min(len(cols), 12)))
    W.row_dimensions[1].height = 48
    for j, t in enumerate(cols):
        c = W.cell(row=2, column=j + 1, value=t)
        c.font = Font(name=F, bold=True, color='FFFFFF'); c.fill = CAB; c.border = BORDE
        c.alignment = Alignment(wrap_text=True, vertical='center')
    for i, fr in enumerate(filas, start=3):
        for j, v in enumerate(fr):
            c = W.cell(row=i, column=j + 1, value=v)
            c.font = Font(name=F, size=10); c.border = BORDE
            c.alignment = Alignment(vertical='top', wrap_text=isinstance(v, str) and len(v) > 40)
        if amarilla:
            W.cell(row=i, column=len(cols)).fill = AMA
    if not filas:
        W.cell(row=3, column=1, value='Sin casos.').font = Font(name=F, size=10, italic=True)
    for j, t in enumerate(cols):
        largo = max([len(s(t))] + [len(s(fr[j])) for fr in filas[:300] if j < len(fr)])
        W.column_dimensions[get_column_letter(j + 1)].width = min(max(10, largo + 2), 60)
    W.freeze_panes = 'C3' if nombre.startswith('Base') else 'A3'
    W.auto_filter.ref = f'A2:{get_column_letter(len(cols))}{max(3, len(filas) + 2)}'
    return W

hoja_tabla('Base lista para importar', 'Cada animal como quedará en la app con tus decisiones aplicadas (informativo). Filtra por «Alertas al importar» para ver los que llegan con un aviso.', cols_imp, base_imp)
for nombre, desc, accion, cols, filas, _ in hojas:
    hoja_tabla(nombre, f'{desc}  ·  {accion}', cols, filas, amarilla=_)
T = hoja_tabla('Trabajos a importar', 'Trabajos de tu base que la app convertirá en eventos con fecha (informativo).', ['Trabajo', 'Columna', 'Fecha', 'Animales'], trab)

out.save(OUT)
print('animales', len(A), dict(cnt))
for nombre, desc, accion, cols, filas, _ in hojas:
    print(f'{nombre}: {len(filas)}')
print('madres', dict(res_cnt))
print('toros', len(toros), [nombre_toro(k) for k, _ in toros.most_common()])
print('aso', dict(resumen_aso))

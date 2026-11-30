import csv
import io
import re
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import datetime, timedelta

DEFAULT_SLANG_MAP = {
    "gak": "tidak", "ga": "tidak", "nggak": "tidak", "enggak": "tidak",
    "gk": "tidak", "tdk": "tidak", "kagak": "tidak", "tak": "tidak", "ndak": "tidak",
    "gakan": "tidak akan", "gakakan": "tidak akan",
    "blm": "belum", "blom": "belum", "jgn": "jangan", "jangn": "jangan",
    "bkn": "bukan", "bukn": "bukan", "tnp": "tanpa",
    "yg": "yang", "yng": "yang", "dgn": "dengan", "dg": "dengan", "dngn": "dengan",
    "krn": "karena", "karna": "karena", "krna": "karena",
    "tp": "tapi", "tpi": "tapi", "ttpi": "tetapi", "utk": "untuk", "untk": "untuk",
    "dr": "dari", "dri": "dari", "dlm": "dalam", "dalm": "dalam",
    "pd": "pada", "pda": "pada", "sm": "sama", "sma": "sama",
    "jg": "juga", "jga": "juga", "dn": "dan", "smp": "sampai", "smpe": "sampai",
    "spt": "seperti", "sprt": "seperti", "kyk": "seperti", "kayak": "seperti", "kek": "seperti",
    "ttg": "tentang", "tntg": "tentang", "sbg": "sebagai", "pdhl": "padahal",
    "klo": "kalau", "kl": "kalau", "klw": "kalau", "kalu": "kalau", "klu": "kalau", "klok": "kalau",
    "biar": "agar", "spy": "supaya", "ato": "atau", "ataw": "atau",
    "tsb": "tersebut", "dll": "dan lain lain", "dsb": "dan sebagainya", "dst": "dan seterusnya",
    "sy": "saya", "sya": "saya", "gw": "saya", "gue": "saya", "gua": "saya", "aku": "saya", "ane": "saya",
    "lu": "kamu", "lo": "kamu", "elu": "kamu", "ente": "kamu", "km": "kamu",
    "dy": "dia", "org": "orang", "orng": "orang", "bpk": "bapak", "bp": "bapak",
    "sdr": "saudara", "bro": "saudara", "bre": "saudara",
    "udah": "sudah", "udh": "sudah", "sdh": "sudah", "uda": "sudah",
    "msh": "masih", "msih": "masih", "lg": "lagi", "lgi": "lagi",
    "jd": "jadi", "jdi": "jadi", "bs": "bisa", "bsa": "bisa",
    "hrs": "harus", "hrus": "harus", "dpt": "dapat", "dpat": "dapat",
    "pny": "punya", "pnya": "punya", "tau": "tahu", "tw": "tahu",
    "liat": "lihat", "lht": "lihat", "dgr": "dengar", "denger": "dengar",
    "blg": "bilang", "ngomong": "bicara", "bikin": "buat",
    "pake": "pakai", "pk": "pakai", "ksh": "beri", "mikir": "pikir", "ngerti": "mengerti",
    "aja": "saja", "aj": "saja", "ajah": "saja", "ajh": "saja",
    "cm": "cuma", "cma": "cuma", "doang": "saja", "doank": "saja",
    "bgt": "banget", "bgtt": "banget", "sgt": "sangat",
    "bener": "benar", "bnr": "benar", "emg": "memang", "emang": "memang", "mmg": "memang",
    "skrg": "sekarang", "skg": "sekarang", "skrang": "sekarang",
    "nnti": "nanti", "nti": "nanti", "kmrn": "kemarin", "kmren": "kemarin", "bsk": "besok",
    "sgr": "segera", "cpt": "cepat", "cepet": "cepat", "trs": "terus", "trus": "terus",
    "sll": "selalu", "slalu": "selalu", "byk": "banyak", "bnyk": "banyak",
    "smua": "semua", "semuanya": "semua", "bbrp": "beberapa",
    "sdkt": "sedikit", "dikit": "sedikit", "krg": "kurang", "lbh": "lebih",
    "jls": "jelas", "psti": "pasti", "pst": "pasti", "bkl": "bakal",
    "mgkn": "mungkin", "mngkin": "mungkin", "tkt": "takut", "skt": "sakit",
    "moga": "semoga", "smg": "semoga", "smngt": "semangat", "saluut": "salut",
    "amin": "aamiin", "amiin": "aamiin", "tlg": "tolong", "tlng": "tolong",
    "mnrt": "menurut", "thn": "tahun", "th": "tahun", "bln": "bulan",
    "tgl": "tanggal", "hr": "hari", "sklh": "sekolah", "krj": "kerja",
    "duit": "uang", "gt": "begitu", "gtu": "begitu", "gitu": "begitu", "bgtu": "begitu",
    "gini": "begini", "bgini": "begini", "nih": "ini", "ni": "ini",
    "tuh": "itu", "tu": "itu", "knp": "kenapa", "knapa": "kenapa",
    "gmn": "bagaimana", "gimana": "bagaimana", "koq": "kok", "donk": "dong",
    "hoaks": "hoax", "ijasah": "ijazah", "ijazahnya": "ijazah",
    "persiden": "presiden", "presdn": "presiden", "walpres": "wapres",
    "iklas": "ikhlas", "rido": "ridho", "hkm": "hukum", "bkt": "bukti",
    "pemerinta": "pemerintah", "rkyat": "rakyat",
    "mabar": "maingame", "tamatin": "maingame",
    "gblk": "goblok", "goblog": "goblok", "goblokk": "goblok",
    "tll": "tolol", "tololl": "tolol", "bgo": "bego", "begok": "bego",
    "anjg": "anjing", "ajg": "anjing", "anjng": "anjing", "anying": "anjing", "ajng": "anjing",
    "bgst": "bangsat", "bngst": "bangsat", "bangsad": "bangsat",
    "bct": "bacot", "bacod": "bacot", "taik": "tai", "taek": "tai",
    "kntl": "kontol", "jmbt": "jembut", "bjngan": "bajingan", "brngsk": "brengsek",
}

DEFAULT_NEGATIONS = {"tidak", "bukan", "belum", "jangan", "tanpa"}

DEFAULT_STOPWORDS = {
    "yang", "di", "dan", "ini", "itu", "dari", "ke", "pada", "untuk", "dengan",
    "adalah", "sebagai", "dalam", "juga", "atau", "ada", "akan", "sudah", "telah",
    "bisa", "dapat", "lagi", "lebih", "saja", "pun", "nya", "ya", "sih", "deh",
    "dong", "kok", "kan", "lah", "kah", "para", "oleh", "tentang", "saat", "ketika"
} - DEFAULT_NEGATIONS

PRAISE_WORDS = {
    "semangat", "mantap", "hebat", "keren", "salut", "bagus",
    "bravo", "selamat", "sukses", "luar", "biasa", "bangga"
}
SATIRE_TARGETS = {
    "mundur", "mundurnya", "pensiun", "tunjangan", "pesangon",
    "gta", "maingame", "plonga", "plongo", "fufufafa", "palsu",
    "ijazah", "mending", "cabut"
}
DEFENSE_ACCUSATIONS = {
    "hoax", "fitnah", "palsu", "ijazah", "isu", "berita", "curang", "salah", "bersalah"
}

KNOWN_DOMAIN_VOCAB = {
    "goblok", "tolol", "bego", "bodoh", "dungu", "bloon", "anjing", "anjir",
    "bangsat", "bajingan", "bacot", "sampah", "munafik", "pengecut", "mampus",
    "tai", "kontol", "jembut", "brengsek", "pecundang", "curang", "koruptor",
    "penipu", "pembohong", "fufufafa", "plonga", "plongo", "bocil", "tengil",
    "haram", "boneka", "memalukan", "bobrok", "mundur", "ijazah", "palsu",
    "hoax", "makzul", "dinasti", "nepotisme", "penjara", "gagal", "hancur",
    "parah", "kacau", "malu", "bohong", "samsul", "otak", "pecat", "turun",
    "semangat", "mantap", "hebat", "keren", "salut", "bagus", "bravo",
    "selamat", "sukses", "dukung", "setuju", "kerja", "nyata", "rakyat",
    "amanah", "cerdas", "dewasa", "bangga", "terima", "kasih", "siap",
    "gibran", "jokowi", "prabowo", "wapres", "presiden", "solo", "paman",
    "mahfud", "deddy", "rocky", "pensiun", "tunjangan", "maingame", "mending",
    "capres", "cawapres", "pemilu", "pilpres", "wakil"
}

_skel_groups = defaultdict(list)
for _w in sorted(KNOWN_DOMAIN_VOCAB):
    _sk = re.sub(r"[aeiou]", "", _w)
    if len(_sk) >= 3:
        _skel_groups[_sk].append(_w)

UNAMBIGUOUS_SKELETONS = {
    _sk: _ws[0] for _sk, _ws in _skel_groups.items() if len(_ws) == 1
}
UNAMBIGUOUS_SKELETONS["plng"] = "plongo"

HOMOGLYPH_MAP = str.maketrans({
    "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "у": "y",
    "і": "i", "ј": "j", "ѕ": "s", "ԁ": "d", "ɡ": "g", "ӏ": "l", "к": "k",
    "м": "m", "н": "h", "т": "t", "в": "b",
    "α": "a", "β": "b", "ε": "e", "ι": "i", "κ": "k", "ν": "v", "ο": "o",
    "ρ": "p", "τ": "t", "υ": "u", "χ": "x",
    "ø": "o", "ð": "d", "þ": "p", "ß": "b", "ı": "i", "ł": "l", "đ": "d",
    "¢": "c", "€": "e", "£": "e", "¥": "y", "§": "s", "©": "c", "®": "r",
    "µ": "u", "×": "x", "¡": "i", "¿": "?", "†": "t",
    "ᴀ": "a", "ʙ": "b", "ᴄ": "c", "ᴅ": "d", "ᴇ": "e", "ғ": "f", "ɢ": "g",
    "ʜ": "h", "ɪ": "i", "ᴊ": "j", "ᴋ": "k", "ʟ": "l", "ᴍ": "m", "ɴ": "n",
    "ᴏ": "o", "ᴘ": "p", "ǫ": "q", "ʀ": "r", "ꜱ": "s", "ᴛ": "t", "ᴜ": "u",
    "ᴠ": "v", "ᴡ": "w", "ʏ": "y", "ᴢ": "z",
})

LEET_MAP = str.maketrans({
    "0": "o", "1": "i", "3": "e", "4": "a", "5": "s",
    "6": "g", "7": "t", "8": "b", "9": "g",
    "@": "a", "$": "s", "!": "i", "|": "i", "+": "t",
})

LEET_AT_WORDS = {
    "aja", "ajah", "ajh", "anjing", "anjg", "anjir", "anak", "apa", "apakah",
    "aku", "anda", "asli", "ancur", "ampas", "alhamdulillah", "amin", "aamiin", "awas"
}

SAFE_ALNUM_RE = re.compile(
    r"^(?:s[123]|d[1234]|g20|p3k|mp3|4g|5g|covid19|0[123]|[0-9]+(?:jt|rb|k|m|th|thn|%|x)?)$"
)

# Alias kolom fleksibel untuk unggahan CSV maupun XLSX
COLUMN_ALIASES = {
    "Komentar": [
        "komentar", "comment", "comments", "text", "teks", "isi", "isi_komentar",
        "isi_post", "content", "body", "pesan", "ulasan", "review", "tweet",
        "caption", "opini", "post", "message", "reply", "balasan", "full_text",
        "comment_text", "komentar_text", "komentar_asli", "kalimat", "statement"
    ],
    "Platform": [
        "platform", "sumber", "media", "channel", "sosmed", "social_media",
        "site", "aplikasi", "app", "source_platform"
    ],
    "Username": [
        "username", "user", "author", "penulis", "nama", "name", "akun",
        "account", "handle", "user_name", "author_name", "screen_name",
        "commenter", "pengguna", "nama_akun", "user_id", "creator"
    ],
    "Tanggal": [
        "tanggal", "date", "datetime", "time", "waktu", "timestamp",
        "created_at", "published_at", "tgl", "post_date", "comment_date",
        "published", "created", "updated_at", "waktu_post"
    ],
    "Source_ID": [
        "source_id", "thread_id", "video_id", "post_id", "url", "link",
        "id_source", "thread", "topic", "judul", "title", "source"
    ],
}


def deobfuscate_symbols_and_fonts(text: str) -> str:
    raw = re.sub(r"[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]", " ", str(text))
    t = unicodedata.normalize("NFKD", raw)
    t = "".join(ch for ch in t if unicodedata.category(ch) not in {"Mn", "Cf"})
    t = t.lower()

    t = t.translate(HOMOGLYPH_MAP)
    t = re.sub(r"http\S+|www\.\S+", " ", t)

    t = re.sub(r"\bgta\s*(?:6|vi)\b", " gta maingame ", t)
    t = re.sub(r"\bmain\s+game\b", " maingame ", t)
    t = re.sub(r"\b([a-z]+)2(an|nya)?\b", r"\1", t)

    t = re.sub(r"(?<![a-z0-9@$])!+|!+(?=\s|$)", " tandaseru ", t)
    t = re.sub(r"\?+", " tandatanya ", t)

    t = re.sub(
        r"(?<![a-z0-9])(?:[a-z0-9@$!|][.\-_*]){2,}[a-z0-9@$!|](?![a-z0-9])",
        lambda m: re.sub(r"[.\-_*]", "", m.group(0)),
        t,
    )
    t = re.sub(r"\b([a-z])(?:\s+([a-z])){2,}\b", lambda m: m.group(0).replace(" ", ""), t)

    out_tokens = []
    for raw_tok in t.split():
        core = raw_tok.strip(".,;:()[]{}\"'~`^&=#%\\/")
        if not core:
            continue

        had_obfuscation = bool(re.search(r"[@$!|*0-9]", core))

        if core.startswith("@"):
            candidate = core.translate(LEET_MAP)
            is_standard_handle = bool(re.match(r"^@[a-z][a-z0-9_.-]{3,}$", core)) and not re.search(r"[@$!|+]", core[1:])
            if (not is_standard_handle) or (candidate in LEET_AT_WORDS) or (candidate in KNOWN_DOMAIN_VOCAB):
                core = candidate
                had_obfuscation = True
            else:
                continue
        else:
            if core.isdigit() or SAFE_ALNUM_RE.match(core):
                continue

        core = re.sub(r"(?<=[a-z0-9@$!|])\*+(?=[a-z0-9@$!|])", "", core)

        if had_obfuscation and re.search(r"[a-z@$!|+]", core):
            mapped_leet = core.translate(LEET_MAP)
            alpha_only = re.sub(r"[^a-z]", "", mapped_leet)
            if alpha_only in KNOWN_DOMAIN_VOCAB or alpha_only in DEFAULT_SLANG_MAP:
                core = alpha_only
            else:
                skel = re.sub(r"[aeiou]", "", alpha_only)
                core = UNAMBIGUOUS_SKELETONS.get(skel, mapped_leet)

        out_tokens.append(core)

    return " ".join(out_tokens)


def normalize_elongated(word: str) -> str:
    if word in {"aamiin", "amiin"}:
        return "aamiin"
    w = re.sub(r"(.)\1{2,}", r"\1", word)
    if len(w) > 3:
        w = re.sub(r"^([a-z])\1+", r"\1", w)
        w = re.sub(r"([a-z])\1+$", r"\1", w)
    return w


# === BEGIN EXTRA SLANG DICT ===
EXTRA_SLANG_UPDATE = {'gak': 'tidak', 'ga': 'tidak', 'gk': 'tidak', 'nggak': 'tidak', 'ngga': 'tidak', 'enggak': 'tidak', 'tdk': 'tidak', 'kagak': 'tidak', 'kgk': 'tidak', 'nda': 'tidak', 'ndak': 'tidak', 'ora': 'tidak', 'bkn': 'bukan', 'blm': 'belum', 'jgn': 'jangan', 'tp': 'tapi', 'ttpi': 'tetapi', 'pdhl': 'padahal', 'walau': 'walaupun', 'yg': 'yang', 'dgn': 'dengan', 'utk': 'untuk', 'krn': 'karena', 'karna': 'karena', 'klo': 'kalau', 'kl': 'kalau', 'kalo': 'kalau', 'jd': 'jadi', 'jdi': 'jadi', 'sdh': 'sudah', 'udah': 'sudah', 'udh': 'sudah', 'lg': 'lagi', 'aj': 'saja', 'aja': 'saja', 'doang': 'saja', 'bgt': 'banget', 'bngt': 'banget', 'bnr': 'benar', 'bener': 'benar', 'emg': 'memang', 'emang': 'memang', 'kyk': 'seperti', 'kayak': 'seperti', 'sm': 'sama', 'dr': 'dari', 'pd': 'pada', 'org': 'orang', 'rkyt': 'rakyat', 'masy': 'masyarakat', 'pem': 'pemerintah', 'gmn': 'bagaimana', 'gimana': 'bagaimana', 'knp': 'kenapa', 'knapa': 'kenapa', 'sy': 'saya', 'gw': 'saya', 'gue': 'saya', 'aku': 'saya', 'lu': 'kamu', 'lo': 'kamu', 'elu': 'kamu', 'kalian': 'kalian', 'mrk': 'mereka', 'dy': 'dia', 'doi': 'dia', 'bs': 'bisa', 'bsa': 'bisa', 'hrs': 'harus', 'msh': 'masih', 'skrg': 'sekarang', 'ntr': 'nanti', 'bsk': 'besok', 'kmrn': 'kemarin', 'thn': 'tahun', 'bln': 'bulan', 'hr': 'hari', 'jam': 'jam', 'byk': 'banyak', 'bnyk': 'banyak', 'sdkt': 'sedikit', 'dikit': 'sedikit', 'smua': 'semua', 'semua': 'semua', 'tiap': 'setiap', 'stiap': 'setiap', 'tlg': 'tolong', 'tolong': 'tolong', 'coba': 'coba', 'cb': 'coba', 'liat': 'lihat', 'lht': 'lihat', 'denger': 'dengar', 'dgr': 'dengar', 'tau': 'tahu', 'tw': 'tahu', 'ngerti': 'mengerti', 'paham': 'paham', 'bilang': 'bilang', 'blg': 'bilang', 'ngomong': 'bicara', 'ngmg': 'bicara', 'dongo': 'bodoh', 'dongok': 'bodoh', 'bego': 'bodoh', 'begok': 'bodoh', 'bgo': 'bodoh', 'bloon': 'bodoh', 'blon': 'bodoh', 'oon': 'bodoh', 'pekok': 'bodoh', 'geblek': 'bodoh', 'gebleg': 'bodoh', 'koplak': 'bodoh', 'pandir': 'bodoh', 'dungu': 'bodoh', 'bodo': 'bodoh', 'bdh': 'bodoh', 'idiot': 'bodoh', 'somplak': 'bodoh', 'goblog': 'goblok', 'gblk': 'goblok', 'gblg': 'goblok', 'tll': 'tolol', 'tlol': 'tolol', 'sinting': 'gila', 'sarap': 'gila', 'sableng': 'gila', 'gilak': 'gila', 'ngaco': 'ngawur', 'asbun': 'ngawur', 'ngasal': 'ngawur', 'bacod': 'bacot', 'cocot': 'bacot', 'nyinyir': 'nyinyir', 'bgst': 'bangsat', 'bangsad': 'bangsat', 'anjir': 'anjing', 'anjay': 'anjing', 'ajg': 'anjing', 'anj': 'anjing', 'asu': 'anjing', 'kampret': 'kampret', 'bajingan': 'bajingan', 'keparat': 'keparat', 'biadab': 'biadab', 'laknat': 'laknat', 'najis': 'najis', 'ampas': 'sampah', 'sampah': 'sampah', 'beban': 'beban', 'muna': 'munafik', 'munafik': 'munafik', 'hoax': 'bohong', 'hoaks': 'bohong', 'penipu': 'penipu', 'pembohong': 'pembohong', 'korup': 'korupsi', 'koruptor': 'korupsi', 'maling': 'korupsi', 'dzalim': 'zalim', 'zolim': 'zalim', 'ancur': 'hancur', 'bobrok': 'bobrok', 'burik': 'buruk', 'jelek': 'buruk', 'busuk': 'buruk', 'payah': 'buruk', 'cacat': 'gagal', 'zonk': 'gagal', 'enek': 'muak', 'jijik': 'muak', 'memuakkan': 'muak', 'memalukan': 'malu', 'kesel': 'kesal', 'kecewa': 'kecewa', 'benci': 'benci', 'plongaplongo': 'plonga plongo', 'fufufafa': 'fufufafa', 'ordal': 'orang dalam', 'dinasti': 'politik dinasti', 'nepotisme': 'nepotisme', 'boneka': 'boneka', 'bocil': 'anak kecil', 'ingusan': 'anak kecil', 'pencitraan': 'pencitraan', 'citra': 'pencitraan', 'gimik': 'gimmick', 'gimmick': 'gimmick', 'omdo': 'omong kosong', 'omon': 'omong kosong', 'baperan': 'baper', 'antikritik': 'anti kritik', 'songong': 'sombong', 'angkuh': 'sombong', 'arogan': 'sombong', 'tengil': 'sombong', 'belagu': 'sombong', 'halu': 'halusinasi', 'ngelawak': 'lawak', 'badut': 'lawak', 'kocak': 'lawak', 'bazer': 'buzzer', 'buzzer': 'buzzer', 'cebong': 'buzzer', 'kadrun': 'buzzer', 'mantul': 'mantap', 'mntp': 'mantap', 'mantab': 'mantap', 'keren': 'keren', 'kece': 'keren', 'cakep': 'bagus', 'hbt': 'hebat', 'hebat': 'hebat', 'bgs': 'bagus', 'bagus': 'bagus', 'joss': 'jos', 'jos': 'jos', 'gacor': 'bagus', 'top': 'bagus', 'pinter': 'pintar', 'pinternya': 'pintar', 'cerdas': 'cerdas', 'smart': 'cerdas', 'jenius': 'cerdas', 'amanah': 'amanah', 'jujur': 'jujur', 'tegas': 'tegas', 'merakyat': 'merakyat', 'santun': 'santun', 'humble': 'rendah hati', 'gercep': 'gerak cepat', 'satset': 'gerak cepat', 'smngt': 'semangat', 'semangat': 'semangat', 'lanjutkan': 'lanjut', 'gaskeun': 'lanjut', 'gas': 'lanjut', 'respect': 'salut', 'salut': 'salut', 'bangga': 'bangga', 'mksh': 'terima kasih', 'makasih': 'terima kasih', 'thx': 'terima kasih', 'thanks': 'terima kasih', 'smg': 'semoga', 'aamiin': 'amin', 'amin': 'amin'}
for _v_name in ('SLANG_DICT', 'SLANG_MAP', 'NORMALIZATION_DICT', 'KAMUS_SLANG'):
    if _v_name in globals() and isinstance(globals()[_v_name], dict):
        globals()[_v_name].update(EXTRA_SLANG_UPDATE)
# === END EXTRA SLANG DICT ===

def preprocess_indonesian_text(
    text: str,
    remove_stopwords: bool = True,
    normalize_slang: bool = True,
    slang_map: dict | None = None,
    stopwords_set: set | None = None,
) -> str:
    active_slang = slang_map if slang_map is not None else DEFAULT_SLANG_MAP
    active_stop = stopwords_set if stopwords_set is not None else DEFAULT_STOPWORDS

    t = deobfuscate_symbols_and_fonts(text)
    t = re.sub(r"[^a-z\s]", " ", t)

    raw_tokens = [normalize_elongated(w) for w in t.split()]

    if normalize_slang:
        expanded = []
        for w in raw_tokens:
            mapped = active_slang.get(w, w)
            expanded.extend(mapped.split())
        tokens = expanded
    else:
        tokens = raw_tokens

    bound_tokens = []
    i = 0
    while i < len(tokens):
        w = tokens[i]
        if w in DEFAULT_NEGATIONS and i + 1 < len(tokens):
            nxt = tokens[i + 1]
            if nxt not in active_stop and len(nxt) > 1:
                bound_tokens.append(w)
                bound_tokens.append(f"{w}_{nxt}")
                if w == "jangan" and nxt in {"percaya", "dengar", "terima", "terpengaruh"}:
                    j = i + 2
                    while j < min(i + 7, len(tokens)):
                        if tokens[j] in DEFENSE_ACCUSATIONS:
                            bound_tokens.append(f"tolak_{tokens[j]}")
                            j += 1
                        elif tokens[j] in {"soal", "tentang", "itu", "ini", "yang", "dan"}:
                            j += 1
                        else:
                            break
                    i = j
                    continue
                i += 2
                continue
        bound_tokens.append(w)
        i += 1

    tok_set = set(bound_tokens)
    if (tok_set & PRAISE_WORDS) and (tok_set & SATIRE_TARGETS):
        bound_tokens = [w for w in bound_tokens if w not in PRAISE_WORDS]
        bound_tokens.extend(["sarkasme_negatif", "sarkasme_negatif"])

    if remove_stopwords:
        tokens_out = [w for w in bound_tokens if w not in active_stop and len(w) > 1]
    else:
        tokens_out = [w for w in bound_tokens if len(w) > 1]

    return " ".join(tokens_out)



# === BEGIN SARCASM V5 UPGRADE ===
LAUGHTER_RE = re.compile(
    r"^(?:(?:ha){2,}h?|(?:he){2,}h?|(?:hi){2,}h?|(?:ho){2,}h?|"
    r"(?:wk){2,}w?|(?:kw){2,}k?|(?:xi){2,}x?|(?:wkw)+k?|(?:awok)+w?k?|(?:wkow)+k?)$"
)

SUBTLE_CRITICISM_WORDS = {
    "aneh", "janggal", "membingungkan", "ngawur", "kacau",
    "mengecewakan", "kecewa", "parah", "miris", "prihatin",
    "lemah", "lambat", "bermasalah", "gagal", "meragukan", "ragu",
}

SUBTLE_CRITICISM_PHRASES = [
    r"\bagak\s+(?:aneh|lain|laen|kurang|bingung|ngawur|kacau|janggal|lucu|gila)\b",
    r"\bkok\s+(?:aneh|gini|begini|begitu|gitu|kurang|malah|bisa\s+gini)\b",
    r"\b(?:masa|masak)\s+(?:iya|sih|gini|begitu|gitu)\b",
    r"\b(?:serius|benaran)\s+(?:nih|ini|begitu|gitu)\b",
    r"\btidak\s+(?:jelas|beres|masuk\s+akal|kompeten|nyambung|becus|wajar)\b",
    r"\bkurang\s+(?:jelas|beres|maksimal|kompeten|tepat|bagus|baik|nyambung|wajar)\b",
    r"\b(?:kerja|prestasi|hasil)\s+apa\b",
]

SLANG_V5_EXTRA = {
    "kinerjanya": "kinerja", "programnya": "program", "kerjanya": "kerja",
    "prestasinya": "prestasi", "kebijakannya": "kebijakan", "hasilnya": "hasil",
    "laen": "lain", "beneran": "benaran", "seriusan": "serius",
    "ngakak": "tawa_sarkas", "lol": "tawa_sarkas", "lmao": "tawa_sarkas",
    "dongo": "bodoh", "dongok": "bodoh", "bego": "bodoh", "begok": "bodoh", "bgo": "bodoh",
    "bloon": "bodoh", "oon": "bodoh", "pekok": "bodoh", "geblek": "bodoh", "koplak": "bodoh",
    "pinter": "pintar", "pinternya": "pintar",
    "gimik": "gimmick", "omdo": "omong kosong", "ordal": "orang dalam",
}

for _dn in ("SLANG_MAP_ID", "SLANG_DICT", "SLANG_MAP"):
    if _dn in globals() and isinstance(globals()[_dn], dict):
        globals()[_dn].update(SLANG_V5_EXTRA)

if "PRAISE_WORDS" in globals() and isinstance(PRAISE_WORDS, set):
    PRAISE_WORDS.update({"pintar", "cerdas", "jenius", "terbaik", "memukau", "fantastis", "juara"})
if "SATIRE_TARGETS" in globals() and isinstance(SATIRE_TARGETS, set):
    SATIRE_TARGETS.update({
        "bodoh", "goblok", "tolol", "tawa_sarkas", "lawak", "badut",
        "gimmick", "pencitraan", "dinasti", "omong",
    })


def preprocess_indonesian_text(text: str, remove_stopwords: bool = True, normalize_slang: bool = True) -> str:
    t = deobfuscate_symbols_and_fonts(text)
    t = re.sub(r"[^a-z\s]", " ", t)

    # Tangkap tawa mengejek (hahahah, wkwkwk, hehe, awokwok) sebelum normalisasi huruf berulang
    raw_tokens = [
        "tawa_sarkas" if LAUGHTER_RE.match(w) else normalize_elongated(w)
        for w in t.split()
    ]

    if normalize_slang:
        expanded = []
        for w in raw_tokens:
            mapped = SLANG_MAP_ID.get(w, w)
            expanded.extend(mapped.split())
        tokens = expanded
    else:
        tokens = raw_tokens

    joined_phrase = " ".join(tokens)
    extra_signals = []
    for pat in SUBTLE_CRITICISM_PHRASES:
        if re.search(pat, joined_phrase):
            extra_signals.append("kritik_halus")

    bound_tokens = []
    i = 0
    while i < len(tokens):
        w = tokens[i]
        if w in NEGATION_WORDS and i + 1 < len(tokens):
            nxt = tokens[i + 1]
            if nxt not in STOPWORDS_ID and len(nxt) > 1:
                bound_tokens.append(w)
                bound_tokens.append(f"{w}_{nxt}")
                if w == "jangan" and nxt in {"percaya", "dengar", "terima", "terpengaruh"}:
                    j = i + 2
                    while j < min(i + 7, len(tokens)):
                        if tokens[j] in DEFENSE_ACCUSATIONS:
                            bound_tokens.append(f"tolak_{tokens[j]}")
                            j += 1
                        elif tokens[j] in {"soal", "tentang", "itu", "ini", "yang", "dan"}:
                            j += 1
                        else:
                            break
                    i = j
                    continue
                i += 2
                continue
        bound_tokens.append(w)
        i += 1

    tok_set = set(bound_tokens)
    has_sarcasm = bool((tok_set & PRAISE_WORDS) and (tok_set & SATIRE_TARGETS))
    if has_sarcasm:
        bound_tokens = [w for w in bound_tokens if w not in PRAISE_WORDS]
        bound_tokens.extend(["sarkasme_negatif", "sarkasme_negatif"])

    has_crit = bool(extra_signals) or bool(tok_set & SUBTLE_CRITICISM_WORDS)
    if extra_signals:
        bound_tokens.extend(extra_signals)

    # Jika pertanyaan memuat kritik halus atau sarkasme, ubah tandatanya -> tanya_retoris
    if "tandatanya" in tok_set and (has_crit or has_sarcasm):
        bound_tokens = ["tanya_retoris" if w == "tandatanya" else w for w in bound_tokens]

    if remove_stopwords:
        tokens_out = [w for w in bound_tokens if w not in STOPWORDS_ID and len(w) > 1]
    else:
        tokens_out = [w for w in bound_tokens if len(w) > 1]

    return " ".join(tokens_out)
# === END SARCASM V5 UPGRADE ===

def parse_datetime_safe(val: str):
    if not val:
        return None
    s = str(val).strip()
    for fmt in (
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%d %H:%M",
        "%Y-%m-%d",
        "%d/%m/%Y %H:%M:%S",
        "%d/%m/%Y %H:%M",
        "%d/%m/%Y",
        "%d-%m-%Y %H:%M:%S",
        "%d-%m-%Y",
        "%m/%d/%Y %H:%M:%S",
        "%m/%d/%Y",
    ):
        try:
            return datetime.strptime(s[:19], fmt)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        return None


def _norm_header(h: str) -> str:
    return re.sub(r"[\s\-]+", "_", str(h or "").strip().lower().lstrip("\ufeff")).strip("_")


def resolve_column_mapping(fieldnames: list[str]) -> dict[str, str | None]:
    norm_to_orig = {}
    for orig in fieldnames:
        if orig is None:
            continue
        nh = _norm_header(orig)
        if nh and nh not in norm_to_orig:
            norm_to_orig[nh] = orig

    mapping = {}
    used_orig = set()
    for canonical, aliases in COLUMN_ALIASES.items():
        found = None
        for alias in aliases:
            na = _norm_header(alias)
            if na in norm_to_orig and norm_to_orig[na] not in used_orig:
                found = norm_to_orig[na]
                break
        if found is None and canonical == "Komentar":
            for nh, orig in norm_to_orig.items():
                if orig not in used_orig and any(
                    k in nh for k in ("komen", "comment", "text", "teks", "ulasan", "review", "pesan", "opini", "content", "isi", "post", "tweet", "caption", "reply")
                ):
                    found = orig
                    break
        mapping[canonical] = found
        if found:
            used_orig.add(found)
    return mapping


def _col_letters_to_index(ref: str) -> int:
    m = re.match(r"([A-Za-z]+)", ref or "")
    if not m:
        return -1
    idx = 0
    for ch in m.group(1).upper():
        idx = idx * 26 + (ord(ch) - ord("A") + 1)
    return idx - 1


def _excel_serial_to_str(val_str: str) -> str:
    try:
        num = float(val_str)
        if 32874 <= num <= 73050:
            dt = datetime(1899, 12, 30) + timedelta(days=num)
            return dt.strftime("%Y-%m-%d %H:%M:%S")
    except ValueError:
        pass
    return val_str


def _read_xlsx_bytes_as_dicts(file_bytes: bytes) -> tuple[list[str], list[dict]]:
    """Pembaca .xlsx ringan murni stdlib (zipfile + ElementTree) agar aman di batas ukuran Vercel."""
    try:
        zf = zipfile.ZipFile(io.BytesIO(file_bytes))
    except zipfile.BadZipFile as exc:
        raise ValueError("File .xlsx tidak valid atau rusak. Pastikan format file adalah Excel Workbook (.xlsx).") from exc

    with zf:
        names = set(zf.namelist())
        shared_strings = []
        if "xl/sharedStrings.xml" in names:
            root_ss = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in root_ss.iter():
                if si.tag.endswith("}si") or si.tag == "si":
                    parts = [t_el.text for t_el in si.iter() if (t_el.tag.endswith("}t") or t_el.tag == "t") and t_el.text]
                    shared_strings.append("".join(parts))

        sheet_candidates = sorted(
            [n for n in names if re.match(r"^xl/worksheets/sheet\d+\.xml$", n)],
            key=lambda s: int(re.search(r"(\d+)", s).group(1)),
        )
        if not sheet_candidates:
            raise ValueError("Worksheet tidak ditemukan di dalam file .xlsx.")

        date_style_ids = set()
        if "xl/styles.xml" in names:
            try:
                root_st = ET.fromstring(zf.read("xl/styles.xml"))
                custom_date_fmts = set()
                for el in root_st.iter():
                    if el.tag.endswith("}numFmt") or el.tag == "numFmt":
                        fmt_code = (el.attrib.get("formatCode") or "").lower()
                        if any(k in fmt_code for k in ("yy", "dd", "mm")):
                            custom_date_fmts.add(int(el.attrib.get("numFmtId", -1)))
                builtin_date_fmts = set(range(14, 23)) | set(range(45, 48))
                for el in root_st.iter():
                    if el.tag.endswith("}cellXfs") or el.tag == "cellXfs":
                        xf_idx = 0
                        for xf in el:
                            if xf.tag.endswith("}xf") or xf.tag == "xf":
                                nid = int(xf.attrib.get("numFmtId", 0))
                                if nid in builtin_date_fmts or nid in custom_date_fmts:
                                    date_style_ids.add(str(xf_idx))
                                xf_idx += 1
            except Exception:
                pass

        root_ws = ET.fromstring(zf.read(sheet_candidates[0]))
        raw_rows = []
        for row_el in root_ws.iter():
            if not (row_el.tag.endswith("}row") or row_el.tag == "row"):
                continue
            row_cells = {}
            max_col = -1
            col_cursor = 0
            for c_el in row_el:
                if not (c_el.tag.endswith("}c") or c_el.tag == "c"):
                    continue
                ref = c_el.attrib.get("r", "")
                c_idx = _col_letters_to_index(ref) if ref else col_cursor
                if c_idx < 0:
                    c_idx = col_cursor
                col_cursor = c_idx + 1
                max_col = max(max_col, c_idx)

                c_type = c_el.attrib.get("t", "")
                c_style = c_el.attrib.get("s", "")
                val = ""
                if c_type == "inlineStr":
                    val = "".join(t.text or "" for t in c_el.iter() if t.tag.endswith("}t") or t.tag == "t")
                else:
                    v_el = next((ch for ch in c_el if ch.tag.endswith("}v") or ch.tag == "v"), None)
                    if v_el is not None and v_el.text is not None:
                        raw_v = v_el.text
                        if c_type == "s":
                            idx_s = int(raw_v)
                            val = shared_strings[idx_s] if 0 <= idx_s < len(shared_strings) else ""
                        elif c_type in ("str", "b", "e"):
                            val = raw_v
                        else:
                            val = _excel_serial_to_str(raw_v) if c_style in date_style_ids else raw_v
                row_cells[c_idx] = val
            if max_col >= 0:
                row_list = [row_cells.get(i, "") for i in range(max_col + 1)]
                if any(str(x).strip() for x in row_list):
                    raw_rows.append(row_list)

        if len(raw_rows) < 2:
            raise ValueError("File .xlsx kosong atau tidak memiliki baris data.")

        headers = [str(h).strip() for h in raw_rows[0]]
        dict_rows = []
        for r_vals in raw_rows[1:]:
            d = {}
            for i, h in enumerate(headers):
                if h:
                    d[h] = r_vals[i] if i < len(r_vals) else ""
            dict_rows.append(d)
        return headers, dict_rows


def _normalize_dict_rows(fieldnames: list[str], raw_dicts: list[dict]) -> list[dict]:
    col_map = resolve_column_mapping(fieldnames)
    kom_col = col_map.get("Komentar")
    if not kom_col:
        found_preview = ", ".join([str(c) for c in fieldnames[:8]])
        raise ValueError(
            "Kolom teks komentar tidak ditemukan. Gunakan nama kolom seperti 'Komentar', 'Comment', 'Text', 'Teks', 'Isi', 'Ulasan', 'Review', atau 'Content'. "
            f"(Kolom terdeteksi: {found_preview})"
        )

    plat_col = col_map.get("Platform")
    user_col = col_map.get("Username")
    src_col = col_map.get("Source_ID")
    date_col = col_map.get("Tanggal")

    rows = []
    for idx, r in enumerate(raw_dicts):
        komentar = str(r.get(kom_col) or "").strip()
        if not komentar:
            continue
        platform = str(r.get(plat_col) or "Umum").strip() if plat_col else "Umum"
        if not platform:
            platform = "Umum"
        username = str(r.get(user_col) or f"user_{idx + 1}").strip() if user_col else f"user_{idx + 1}"
        if not username:
            username = f"user_{idx + 1}"

        if platform == "Kaskus":
            if username == "Username" or komentar == "Isi Post" or komentar.endswith("Bagikan"):
                continue
            username = username.lstrip("@")

        source_id = str(r.get(src_col) or "source_default").strip() if src_col else "source_default"
        if not source_id:
            source_id = "source_default"
        tanggal_str = str(r.get(date_col) or "").strip() if date_col else ""
        dt_obj = parse_datetime_safe(tanggal_str)
        kom_norm = re.sub(r"\s+", " ", komentar.lower()).strip()

        rows.append({
            "Platform": platform,
            "Source_ID": source_id,
            "Tanggal": tanggal_str,
            "Tanggal_dt": dt_obj,
            "Username": username,
            "Account_ID": f"{platform} | {username}",
            "Komentar": komentar,
            "Komentar_Norm": kom_norm,
            "Char_Len": len(komentar),
        })
    return rows


def parse_csv_rows(csv_text: str) -> list[dict]:
    cleaned_text = str(csv_text).lstrip("\ufeff")
    first_line = cleaned_text.splitlines()[0] if cleaned_text.splitlines() else ""
    delimiter = ";" if first_line.count(";") > first_line.count(",") else ","
    reader = csv.DictReader(io.StringIO(cleaned_text), delimiter=delimiter)
    if not reader.fieldnames:
        raise ValueError("Header CSV tidak ditemukan.")
    return _normalize_dict_rows(list(reader.fieldnames), list(reader))


def parse_uploaded_file_bytes(file_bytes: bytes, filename: str = "") -> list[dict]:
    ext = (filename or "").lower().strip()
    is_zip_sig = file_bytes[:4] == b"PK\x03\x04"
    if ext.endswith(".xlsx") or (not ext.endswith(".csv") and is_zip_sig):
        headers, raw_dicts = _read_xlsx_bytes_as_dicts(file_bytes)
        return _normalize_dict_rows(headers, raw_dicts)
    csv_text = file_bytes.decode("utf-8-sig", errors="replace")
    return parse_csv_rows(csv_text)


def extract_account_features_from_rows(rows: list[dict]) -> list[dict]:
    grouped = defaultdict(list)
    for r in rows:
        grouped[r["Account_ID"]].append(r)

    accounts = []
    for acc_id, items in grouped.items():
        items_sorted = sorted(items, key=lambda x: x["Tanggal_dt"] or datetime.min)
        n_comments = len(items_sorted)
        n_sources = len({x["Source_ID"] for x in items_sorted})

        times = [x["Tanggal_dt"] for x in items_sorted if x["Tanggal_dt"] is not None]
        if len(times) > 1:
            span_hours = (times[-1] - times[0]).total_seconds() / 3600.0
            diffs_sec = [(times[i + 1] - times[i]).total_seconds() for i in range(len(times) - 1)]
            mean_interval_hours = (sum(diffs_sec) / len(diffs_sec)) / 3600.0
        else:
            span_hours = 0.0
            mean_interval_hours = 0.0

        freq_per_hour = n_comments / max(span_hours, 1.0)
        unique_texts = len({x["Komentar_Norm"] for x in items_sorted})
        dup_ratio = 1.0 - (unique_texts / n_comments)

        all_tokens = " ".join(x["Komentar_Norm"] for x in items_sorted).split()
        text_diversity = (len(set(all_tokens)) / len(all_tokens)) if all_tokens else 0.0
        mean_char_len = sum(x["Char_Len"] for x in items_sorted) / n_comments

        accounts.append({
            "Account_ID": acc_id,
            "Platform": items_sorted[0]["Platform"],
            "Username": items_sorted[0]["Username"],
            "jumlah_komentar": n_comments,
            "jumlah_source_unik": n_sources,
            "rentang_aktivitas_jam": round(span_hours, 3),
            "rata_interval_jam": round(mean_interval_hours, 3),
            "frekuensi_per_jam": round(freq_per_hour, 3),
            "rasio_duplikasi": round(dup_ratio, 4),
            "rata_panjang_karakter": round(mean_char_len, 2),
            "keragaman_teks": round(text_diversity, 4),
            "sampel_komentar": [x["Komentar"] for x in items_sorted[:10]],
        })

    return accounts

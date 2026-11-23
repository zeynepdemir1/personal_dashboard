// Production sunucusu: `dist/` altındaki derlenmiş uygulamayı sunar ve
// Google Calendar'ın gizli iCal linkini sunucu tarafında proxy'ler (bkz.
// PLAN.md Aşama 13). Yerel geliştirmedeki Vite dev-proxy'nin (vite.config.ts)
// production karşılığı budur — istemci kodu (src/lib/googleCalendar.ts,
// src/lib/ollama.ts) hangi ortamda olduğunu bilmez, ikisinde de aynı
// `/api/calendar.ics` ve `/api/ollama/*` yollarına istek atar.
//
// Ollama İÇİN BİLEREK bir proxy YOK: Ollama yalnızca Zeynep'in kendi
// bilgisayarında çalışıyor, production sunucusunun onu görmesi mümkün
// değil. /api/ollama/* burada kasıtlı olarak 404 döner — istemci
// (useOllamaStatus) bunu zaten "bağlı değil" olarak yorumluyor, hata
// fırlatmıyor.
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { getGcalSources } from './gcal-sources.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Yerel `node server.js` denemeleri için .env.local'i elle yükle (Node
// prod'da bunu yapmaz, zaten platform ortam değişkenlerini process.env'e
// kendisi koyar). Dosya yoksa (production'da olduğu gibi) sessizce geç —
// zaten var olan process.env değerlerinin üstüne yazmaz.
function loadLocalEnvFile() {
  const envPath = path.join(__dirname, '.env.local');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf-8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (key && !(key in process.env)) process.env[key] = value;
  }
}
loadLocalEnvFile();

const PORT = process.env.PORT || 3000;
const GCAL_SOURCES = getGcalSources(process.env);
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const CRON_SECRET = process.env.CRON_SECRET;

const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY;
const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET;
const CLOUDINARY_CONFIGURED = !!(CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET);
if (CLOUDINARY_CONFIGURED) {
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
  });
} else {
  console.warn('[server] Cloudinary ortam değişkenleri eksik — fotoğraf yükleme devre dışı kalacak.');
}

const SERPAPI_KEY = process.env.SERPAPI_KEY;
const UPSTASH_REDIS_REST_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_REDIS_REST_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
// Upstash'in kendisi (Program Keşfi'nden bağımsız) — Aşama 20'deki
// merkezi durum depolama (/api/state) SADECE bu ikisine ihtiyaç duyuyor,
// SERPAPI_KEY'e değil. DISCOVER_CONFIGURED (aşağıda) Program Keşfi'ne
// özel, SerpApi'yi de şart koşuyor.
const UPSTASH_CONFIGURED = !!(UPSTASH_REDIS_REST_URL && UPSTASH_REDIS_REST_TOKEN);
const DISCOVER_CONFIGURED = !!(SERPAPI_KEY && UPSTASH_REDIS_REST_URL && UPSTASH_REDIS_REST_TOKEN);
if (!DISCOVER_CONFIGURED) {
  console.warn('[server] SerpApi/Upstash ortam değişkenleri eksik — Program Keşfi devre dışı kalacak.');
}
if (!UPSTASH_CONFIGURED) {
  console.warn('[server] Upstash ortam değişkenleri eksik — merkezi durum depolama (/api/state) devre dışı kalacak.');
}

// Sabit zamanlı (timing-safe) string karşılaştırma — parola/sır
// kontrollerinde `===`/`!==` yerine bunu kullanıyoruz, çünkü `===` bir
// eşleşmezlik bulur bulmaz döner ve bu küçük zaman farkı teorik olarak
// karakter karakter parola tahmin etmekte (timing attack) kullanılabilir.
// Önce sabit uzunlukta (32 byte) hash'liyoruz ki farklı uzunluktaki
// girdilerde de crypto.timingSafeEqual çökmesin.
function timingSafeStringEqual(a, b) {
  const ah = createHash('sha256').update(String(a)).digest();
  const bh = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(ah, bh);
}

// Site geneli erişim koruması (bkz. PLAN.md Aşama 17, madde 1-2) — site
// artık zdemir.tech üzerinden herkese açık olduğu için eklendi. Çoklu
// kullanıcı/hesap sistemi DEĞİL: tek bir paylaşılan parola (SITE_PASSWORD)
// + imzalı bir oturum çerezi. Oturum durumu sunucuda TUTULMUYOR (stateless)
// — Render'ın ücretsiz planı sık sık yeniden başladığı için (bkz. Aşama 16)
// bellekte tutulan bir oturum listesi her yeniden başlatmada herkesi
// çıkışa zorlardı. Bunun yerine çerezin kendisi HMAC ile imzalanıyor;
// SESSION_SECRET değişirse (ör. şüpheli bir erişim sonrası) TÜM oturumlar
// aynı anda geçersiz olur — bu da bir çeşit "herkesi çıkışa zorla" aracı.
const SITE_PASSWORD = process.env.SITE_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;
const AUTH_CONFIGURED = !!(SITE_PASSWORD && SESSION_SECRET);
if (!AUTH_CONFIGURED) {
  console.warn('[server] SITE_PASSWORD/SESSION_SECRET tanımlı değil — site KORUMASIZ kalacak. Bunu production\'da ASLA böyle bırakma.');
}

// PLAN.md Aşama 28 — Zeynep site parolasını kendi belirlediği bir şeyle
// değiştirebilsin istedi (eskiden SITE_PASSWORD sabit bir env değişkeniydi,
// değiştirmek Render'ın panelinden elle yapılıp yeniden deploy gerektirirdi).
// Redis'te (`auth:password`) DEĞİŞTİRİLMİŞ bir parola varsa o kullanılıyor;
// yoksa (hiç değiştirilmemişse) env değişkenine (SITE_PASSWORD) düşülüyor —
// böylece ilk kurulumda hiçbir şey bozulmuyor. Redis'e ulaşılamazsa (geçici
// bir ağ sorunu) da env değişkenine düşülüyor, giriş tamamen kilitlenmiyor.
async function getActivePassword() {
  if (UPSTASH_CONFIGURED) {
    try {
      const stored = await redis('GET', 'auth:password');
      if (typeof stored === 'string' && stored) return stored;
    } catch (err) {
      console.error('[server] Redis\'ten aktif parola okunamadı, env değişkenine düşülüyor:', err);
    }
  }
  return SITE_PASSWORD;
}

const SESSION_COOKIE = 'mgp_session';
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 gün
// GitHub Actions'ın X-Cron-Secret ile zaten kendi başına koruduğu uç
// noktalar — bunlar oturum çerezi OLMADAN da çağrılabilmeli (GitHub
// Actions'ın tarayıcı çerezi olamaz), kendi CRON_SECRET kontrolleri zaten
// route içinde var.
const CRON_ONLY_PATHS = new Set(['/api/notify/daily', '/api/discover/scan']);

// GÜVENLİK: imza anahtarına AKTİF PAROLANIN özeti de katılıyor. Böylece
// parola değiştirildiği (veya "Şifremi unuttum" sonrası yenilendiği) anda,
// eski parolayla açılmış TÜM oturumlar (ör. çalınmış bir çerez, başka bir
// cihazda açık kalmış oturum) kendiliğinden geçersiz oluyor. Eskiden çerez
// 30 gün boyunca parola değişse bile geçerli kalıyordu.
// Her istekte Redis'e gitmemek için aktif parola kısa süre bellekte tutuluyor.
let passwordCache = { value: null, at: 0 };
const PASSWORD_CACHE_MS = 30 * 1000;
async function getActivePasswordCached() {
  if (passwordCache.value && Date.now() - passwordCache.at < PASSWORD_CACHE_MS) return passwordCache.value;
  const value = await getActivePassword();
  passwordCache = { value, at: Date.now() };
  return value;
}

function sessionKey(activePassword) {
  const pwDigest = createHash('sha256').update(String(activePassword)).digest('hex');
  return `${SESSION_SECRET}:${pwDigest}`;
}

function signSession(expiresAt, activePassword) {
  const payload = String(expiresAt);
  const sig = createHmac('sha256', sessionKey(activePassword)).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifySession(token, activePassword) {
  if (!token || typeof token !== 'string') return false;
  const dot = token.indexOf('.');
  if (dot === -1) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expectedSig = createHmac('sha256', sessionKey(activePassword)).update(payload).digest('hex');
  if (sig.length !== expectedSig.length) return false;
  const sigBuf = Buffer.from(sig, 'hex');
  const expectedBuf = Buffer.from(expectedSig, 'hex');
  // Hex olmayan karakterler daha kısa bir buffer üretir; timingSafeEqual
  // farklı uzunlukta fırlatıp isteği 500'e düşürmesin.
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) return false;
  const expiresAt = Number(payload);
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  const out = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    // Bozuk yüzde kodlaması (ör. "%E0%A4%A") decodeURIComponent'i
    // fırlatıp isteği 500'e düşürmesin — o çerezi yok say.
    try {
      out[part.slice(0, eq).trim()] = decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      // geçersiz çerez değeri
    }
  }
  return out;
}

const LOGIN_PAGE_HTML = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Giriş — Mühendis Gelişim Portalı</title>
<style>
  html,body{margin:0;padding:0;background:#FBF1F0;color:#3D2B2E;font-family:-apple-system,'IBM Plex Sans',Helvetica,sans-serif;}
  body{min-height:100vh;display:flex;align-items:center;justify-content:center;}
  form{display:flex;flex-direction:column;gap:14px;width:280px;padding:36px 30px;background:#FFFBFA;border:1px solid #E8D3D3;border-radius:6px;}
  h1{margin:0 0 4px;font-size:18px;font-weight:500;text-align:center;}
  input{padding:12px 14px;border:1px solid #D5C5C8;border-radius:4px;font-size:14px;background:#FFFFFF;color:#3D2B2E;outline:none;letter-spacing:0.15em;text-align:center;}
  input:focus{border-color:#DB7F8E;}
  button{padding:12px 0;border:none;border-radius:4px;background:#604D53;color:#FFDBDA;font-size:13px;cursor:pointer;}
  button:hover{background:#4A3B3E;}
  #err{color:#B0554F;font-size:12.5px;text-align:center;min-height:16px;}
  #forgot{background:none;border:none;color:#8C6B70;font-size:11.5px;cursor:pointer;padding:2px;text-decoration:underline;text-underline-offset:2px;}
  #forgot:hover{color:#604D53;}
  #forgotMsg{font-size:11.5px;text-align:center;min-height:14px;color:#8C6B70;}
</style>
</head>
<body>
<form id="f">
  <h1>Mühendis Gelişim Portalı</h1>
  <input id="p" type="password" placeholder="Parola" autocomplete="current-password" autofocus />
  <button type="submit">Giriş</button>
  <div id="err"></div>
  ${TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID ? '<button type="button" id="forgot">Şifremi unuttum</button><div id="forgotMsg"></div>' : ''}
</form>
<script>
document.getElementById('f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const password = document.getElementById('p').value;
  const err = document.getElementById('err');
  err.textContent = '';
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      location.reload();
    } else if (res.status === 429) {
      err.textContent = 'Çok fazla deneme yapıldı, biraz sonra tekrar dene.';
    } else if (res.status === 503) {
      err.textContent = 'Giriş şu an geçici olarak kullanılamıyor, biraz sonra tekrar dene.';
    } else {
      err.textContent = 'Yanlış parola.';
    }
  } catch {
    err.textContent = 'Bağlantı hatası, tekrar dene.';
  }
});
const forgotBtn = document.getElementById('forgot');
if (forgotBtn) {
  forgotBtn.addEventListener('click', async () => {
    const msg = document.getElementById('forgotMsg');
    forgotBtn.disabled = true;
    msg.textContent = 'gönderiliyor…';
    try {
      const res = await fetch('/api/forgot-password', { method: 'POST' });
      if (res.ok) {
        msg.textContent = 'Telegram\\'a gönderildi, kontrol et.';
      } else if (res.status === 429) {
        msg.textContent = 'Az önce gönderildi, birkaç dakika bekle.';
      } else {
        msg.textContent = 'Gönderilemedi, tekrar dene.';
      }
    } catch {
      msg.textContent = 'Bağlantı hatası, tekrar dene.';
    } finally {
      forgotBtn.disabled = false;
    }
  });
}
</script>
</body>
</html>`;

// Brute-force yavaşlatması: aynı IP art arda çok denerse bir süre
// kilitleniyor. Upstash Redis'te tutuluyor (bkz. PLAN.md) — ESKİDEN
// bellek içi bir Map'teydi, bu da hem Render yeniden başlayınca hem de
// (asıl sorun) `req.ip` farklı istek farklı değerler çözerse hiç
// birikmiyordu; canlıda gerçek testle doğrulandı (15 ardışık yanlış
// denemede 401/429 karışık/rastgele geldi, düzenli bir kilit yoktu).
// Redis TEK bir yerde tutulduğu için artık hem kalıcı hem (birden fazla
// instance olsa bile) paylaşılan bir sayaç.
//
// GÜVENLİK — Zeynep'in açık tercihi: Redis'e ulaşılamazsa giriş TAMAMEN
// REDDEDİLİR (fail-closed), asla "koruma devre dışı, yine de izin ver"
// şeklinde AÇIK kalmaz — rate limiter'ın kendisi çalışmıyorsa parolayı
// hiç kontrol etmemek, onu korumasız bırakmaktan daha güvenlidir.
const LOGIN_MAX_ATTEMPTS = 5;
// 5 yanlış denemede 15 dakika kilit (eskiden 1 dk idi: IP başına günde
// ~7000 deneme yapılabiliyordu, şimdi ~480).
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;

// Canlıda `trust proxy` ayarının gerçekten doğru IP'yi çözdüğünü
// (Render loglarından) sonradan doğrulayabilmek için her giriş
// denemesinde IP'nin SON İKİ SEKİZLİSİ MASKELENEREK loglanıyor (ör.
// "203.0.xxx.xxx") — tam IP log dosyasına yazılmıyor, sadece hangi geniş
// ağdan geldiği ve (en önemlisi) ART ARDA GELEN DENEMELERİN AYNI
// MASKELENMİŞ DEĞERİ GÖSTERİP GÖSTERMEDİĞİ görülebiliyor.
function maskIp(ip) {
  if (!ip || typeof ip !== 'string') return 'unknown';
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  const v4Match = v4.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (v4Match) return `${v4Match[1]}.${v4Match[2]}.xxx.xxx`;
  const groups = ip.split(':');
  if (groups.length >= 3) return `${groups[0]}:${groups[1]}:xxxx…`;
  return 'xxxx';
}

function loginFailKey(ip) {
  return `loginrate:fail:${ip}`;
}
function loginLockKey(ip) {
  return `loginrate:lock:${ip}`;
}

// true/false DEĞİL — Redis'e hiç ulaşılamazsa hata fırlatır (çağıran yer
// bunu 503 ile fail-closed olarak ele alıyor).
async function isLoginLocked(ip) {
  const locked = await redis('GET', loginLockKey(ip));
  return !!locked;
}

async function recordLoginAttempt(ip, success) {
  if (success) {
    await redis('DEL', loginFailKey(ip), loginLockKey(ip));
    return;
  }
  const count = await redis('INCR', loginFailKey(ip));
  if (count === 1) {
    // İlk başarısız denemeden LOGIN_LOCKOUT_MS sonra sayaç kendiliğinden
    // sıfırlanır — eşiğe ulaşılamadıysa sonsuza kadar birikmesin diye.
    await redis('PEXPIRE', loginFailKey(ip), LOGIN_LOCKOUT_MS);
  }
  if (count >= LOGIN_MAX_ATTEMPTS) {
    await redis('SET', loginLockKey(ip), '1', 'PX', LOGIN_LOCKOUT_MS);
  }
}

const app = express();
// Hangi framework'ün çalıştığını (Express) karşı tarafa söylemenin bir
// faydası yok — bedava bir keşif/parmak izi sinyali, kapatıyoruz.
app.disable('x-powered-by');

// zdemir.tech Cloudflare → Render zinciri arkasında çalışıyor (gerçek
// istekle doğrulandı: hem özel alan adı hem Render'ın kendi
// *.onrender.com adresi AYNI Cloudflare katmanından geçiyor — bu,
// Render'ın platform altyapısının bir parçası, Zeynep'in ayrıca eklediği
// bir şey değil; yani bu uygulamaya Cloudflare'ı ATLAYARAK ulaşmanın bir
// yolu yok). `trust proxy`'yi sabit bir hop sayısına (eski: `1`) göre
// ayarlamak riskliydi — saldırgan X-Forwarded-For/CF-Connecting-IP
// başlığını kendi uydurabilir, sunucu da bunu "tek güvenilir hop"
// sanıp olduğu gibi kabul edebilirdi. Bunun yerine Cloudflare'ın resmi,
// yayınlanmış IP aralıklarını (https://www.cloudflare.com/ips/)
// kullanıyoruz: Express/`proxy-addr` (bkz. aşağıdaki not), X-Forwarded-For
// zincirini SADECE bağlanan taraf GERÇEKTEN bu aralıklardan biriyse
// güvenilir sayıyor. Böylece bir saldırganın uydurduğu IP, ancak o
// bağlantı gerçekten Cloudflare üzerinden geliyorsa işe yarayabilir — ki
// o durumda zaten Cloudflare kendi gözlemlediği GERÇEK istemci IP'sini
// (saldırganın bilgisayarının asıl adresini) header'a yazıyor, saldırganın
// uydurduğu değeri değil. Bağlanan taraf bu listede değilse (ör. ileride
// altyapı değişirse) `req.ip` ham soket adresine düşer — bu durumda rate
// limiter tüm istekleri aynı adresmiş gibi görür (yanlış ama GÜVENLİ bir
// başarısızlık biçimi: sahtecilikle atlatılamaz, sadece gereğinden
// kısıtlayıcı olur).
//
// NOT: `proxy-addr` paketinde (Express'in trust-proxy/IP hesaplamasını
// yapan bağımlılığı) tam da bu CIDR/subnet güven kontrolünü etkileyen
// kritik bir güvenlik açığı vardı (GHSA-jqcg-44mw-7w3h) — `npm audit fix`
// ile 2.0.7'den 2.0.8'e yamalandı (bkz. PLAN.md). Bu liste o yama
// OLMADAN güvenilir şekilde çalışmazdı.
const CLOUDFLARE_IP_RANGES = [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
  '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
];
// Render, çoğu çok kiracılı PaaS gibi muhtemelen Cloudflare'ın edge'i ile
// konteynerin arasına KENDİ iç yönlendirme/yük dengeleme katmanını
// koyuyor (Cloudflare'ın hangi müşteriye ait konteynere gideceğine karar
// vermesi gerekiyor) — bu, bağlanan soketin Cloudflare'ın KENDİSİ değil,
// Render'ın özel/iç ağ adresi olacağı anlamına gelir. Bunu Render'ın
// belgelerinden/kodundan KESİN olarak doğrulayamadım (tahmin, kesin bilgi
// değil) — bu yüzden ihtiyatlı davranıp 'loopback'/'linklocal'/
// 'uniquelocal' (tüm standart özel/iç IP aralıkları, RFC1918 dahil) de
// güven listesine ekleniyor. Bunu güvenli kılan şey: bu aralıklar internet
// üzerinde YÖNLENDİRİLEMEZ — bir saldırgan TCP bağlantısının kaynak
// adresini "10.x.x.x" gibi gösteremez (TCP'nin üç yönlü el sıkışması
// bunu gerektirir, UDP'deki gibi basit paket sahteciliği işe yaramaz) —
// yani bu adresler SADECE Render'ın kendi iç altyapısından gelebilir,
// dışarıdan asla. Zincir şimdi şöyle çözülüyor: ham soket adresi (Render
// iç ağı ya da doğrudan Cloudflare, hangisiyse) güvenilirse bir sonraki
// X-Forwarded-For girdisine bakılır; o da Cloudflare aralığındaysa
// (Cloudflare kendi iç hop'unu eklediyse) ona da bakılır; ilk GÜVENİLMEYEN
// (yani ne özel ne Cloudflare olan) adres bulunduğunda orada durulur — bu
// da saldırganın başlığa eklediği sahte adresleri atlayıp gerçek istemci
// IP'sine ulaşır. Render'ın gerçek iç mimarisi bu varsayımdan farklıysa
// (ör. hiç iç hop yoksa) bu liste fazladan ama ZARARSIZ bir güvenlik payı
// olur; eksik olsaydı zarar verebilirdi.
app.set('trust proxy', [...CLOUDFLARE_IP_RANGES, 'loopback', 'linklocal', 'uniquelocal']);

// Basit güvenlik başlıkları (clickjacking/MIME sniffing) — helmet gibi
// bir bağımlılık eklemeye gerek yok, tek satırlık bir middleware yeterli.
// Auth kontrolünden ÖNCE tanımlanıyor ki giriş sayfasının kendisi de
// (özellikle X-Frame-Options — parola formunun bir iframe'e gömülüp
// tıklama kaçırma/clickjacking saldırısına açık olmaması için) bu
// başlıklarla korunsun.
app.use((_req, res, next) => {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  // Tarayıcı siteye bir kez HTTPS ile girdikten sonra 1 yıl boyunca asla
  // düz HTTP denemesin (ortadaki adam / SSL-strip saldırısına karşı).
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Herkese açık statik portfolyo (/portfolio/*) — Zeynep'in site genelindeki
// parola korumasının TEK istisnası. Yukarıdaki güvenlik başlıkları
// middleware'inden SONRA ama aşağıdaki oturum/parola kontrolünden ÖNCE
// tanımlanıyor ki bu yollar hem X-Frame-Options vb. ile korunsun hem de
// oturum çerezi aranmadan servis edilsin.
//
// Yol güvenliği — `express.static`'in kendi (yaygın kullanılan, test
// edilmiş) `send` paketine bırakılıyor, elle bir path-traversal kontrolü
// YAZILMADI çünkü gerçek istekle (curl --path-as-is, yani tarayıcı/istemci
// tarafı normalizasyonu devre dışı) doğrulandı:
//   - `app.use('/portfolio', ...)` mount'u segment sınırına saygılı —
//     `/portfolioX`, `/portfolio.evil` gibi yollar BU middleware'e HİÇ
//     girmiyor (Express'in kendi prefix eşleştirmesi).
//   - `/portfolio/../api/state`, `/portfolio/%2e%2e/api/state`,
//     `/portfolio/..%2fapi/state` gibi gerçek (ham, decode edilmemiş)
//     traversal denemeleri mount'a GİRİYOR ama `express.static` hiçbir
//     dosya sunmuyor (kök dizinin dışına çıkmaya izin vermiyor) ve
//     `next()` çağırıyor — bu noktada Express `req.path`/`req.url`'i
//     TAM ORİJİNAL haliyle (`/portfolio/../api/state` vb.) geri
//     yüklüyor, yani aşağıdaki normal oturum kontrolüne düşüyor (o da
//     bunu `/api/*` sanmıyor, giriş ekranını gösteriyor — asla 401
//     korumalı bir API'ye ya da gerçek uygulama içeriğine sızmıyor).
//   - `express.static` sadece GET/HEAD'i işliyor; POST gibi diğer
//     metodlar da aynı şekilde `next()` ile aşağıya, normal oturum
//     kontrolüne düşüyor.
// `/api/*` bu mount'un tamamen dışında — hiçbir zaman buraya girmiyor.
const PORTFOLIO_DIR = path.join(__dirname, 'public-portfolio');
app.use(
  '/portfolio',
  express.static(PORTFOLIO_DIR, {
    dotfiles: 'ignore',
    index: 'index.html',
    setHeaders: (res, filePath) => {
      // HTML her zaman yeniden doğrulansın (içerik güncellenince eski
      // sürüm önbellekte takılı kalmasın); CSS/JS gibi varlıklar kısa
      // bir süre (5dk) önbelleklenebilir.
      res.setHeader('Cache-Control', filePath.endsWith('.html') ? 'no-cache' : 'public, max-age=300');
    },
  }),
);

app.use(async (req, res, next) => {
  if (!AUTH_CONFIGURED) {
    next();
    return;
  }
  if (req.path === '/api/login' || req.path === '/api/forgot-password' || CRON_ONLY_PATHS.has(req.path)) {
    next();
    return;
  }
  const cookies = parseCookies(req);
  if (verifySession(cookies[SESSION_COOKIE], await getActivePasswordCached())) {
    next();
    return;
  }
  if (req.path.startsWith('/api/')) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  res.type('html').send(LOGIN_PAGE_HTML);
});

app.post('/api/login', express.json(), async (req, res) => {
  if (!AUTH_CONFIGURED) {
    res.status(503).json({ error: 'auth not configured' });
    return;
  }
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  console.info(`[server] Giriş denemesi — ip=${maskIp(ip)}`);
  try {
    if (await isLoginLocked(ip)) {
      res.status(429).json({ error: 'too many attempts' });
      return;
    }
  } catch (err) {
    console.error('[server] Rate-limit durumu okunamadı (Redis erişilemedi) — giriş fail-closed reddediliyor:', err);
    res.status(503).json({ error: 'rate limit unavailable' });
    return;
  }
  const password = req.body?.password;
  const activePassword = await getActivePassword();
  const ok = typeof password === 'string' && timingSafeStringEqual(password, activePassword);
  try {
    await recordLoginAttempt(ip, ok);
  } catch (err) {
    console.error('[server] Giriş denemesi kaydedilemedi (Redis erişilemedi) — giriş fail-closed reddediliyor:', err);
    res.status(503).json({ error: 'rate limit unavailable' });
    return;
  }
  if (!ok) {
    res.status(401).json({ error: 'wrong password' });
    return;
  }
  const expiresAt = Date.now() + SESSION_MAX_AGE_MS;
  res.cookie(SESSION_COOKIE, signSession(expiresAt, activePassword), {
    httpOnly: true,
    // NODE_ENV'e güvenmiyoruz — Render bunu her zaman 'production' olarak
    // ayarlamayabilir. Bunun yerine `trust proxy` sayesinde Express'in
    // X-Forwarded-Proto'dan doğru şekilde hesapladığı req.secure'a bakıyoruz
    // (bu istek gerçekten https üzerinden mi geldi).
    secure: req.secure,
    sameSite: 'lax',
    maxAge: SESSION_MAX_AGE_MS,
    path: '/',
  });
  res.json({ ok: true });
});

// Şifremi unuttum (bkz. PLAN.md Aşama 27) — Zeynep yanlışlıkla çıkış
// yapıp parolayı hatırlamadığı bir durumda kilitli kaldı. Gerçek bir
// "parola sıfırlama" akışı (e-posta, token vb.) bu tek kullanıcılı, e-posta
// altyapısı olmayan araç için orantısız olurdu — bunun yerine zaten
// kurulu olan Telegram botu üzerinden (bkz. Aşama 15) MEVCUT parolayı
// SADECE kendi Telegram sohbetine gönderiyor. Yanıt gövdesinde parola
// asla dönmüyor — çağıran kişi (bu uç nokta giriş korumasının dışında
// olduğu için herkes çağırabilir) parolayı HTTP yanıtından öğrenemez,
// sadece Zeynep'in kendi Telegram'ına ulaşır. Basit bir IP başına
// soğuma süresiyle (5 dk) Telegram'ın spam mesajla doldurulması
// engelleniyor.
const forgotPasswordAttempts = new Map(); // ip -> son gönderim zamanı
const FORGOT_PASSWORD_COOLDOWN_MS = 5 * 60 * 1000;
const FORGOT_PASSWORD_GLOBAL_COOLDOWN_MS = 60 * 1000;
let lastForgotPasswordGlobal = 0;

app.post('/api/forgot-password', async (req, res) => {
  if (!AUTH_CONFIGURED) {
    res.status(503).json({ error: 'auth not configured' });
    return;
  }
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    res.status(503).json({ error: 'telegram not configured' });
    return;
  }
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const last = forgotPasswordAttempts.get(ip) || 0;
  const now = Date.now();
  // IP başına soğumaya ek olarak GLOBAL bir soğuma: saldırgan IP değiştirerek
  // Telegram'ı mesaj yağmuruna tutamasın.
  if (now - last < FORGOT_PASSWORD_COOLDOWN_MS || now - lastForgotPasswordGlobal < FORGOT_PASSWORD_GLOBAL_COOLDOWN_MS) {
    res.status(429).json({ error: 'too soon' });
    return;
  }
  // Map sınırsız büyümesin (çok sayıda farklı IP ile bellek şişirme).
  if (forgotPasswordAttempts.size > 1000) forgotPasswordAttempts.clear();
  forgotPasswordAttempts.set(ip, now);
  lastForgotPasswordGlobal = now;
  try {
    const activePassword = await getActivePassword();
    await sendTelegramMessage(
      `🔑 Mühendis Gelişim Portalı — giriş sayfasındaki "Şifremi unuttum" ile istendi.\n\nParolan: ${activePassword}`,
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('[server] Şifre hatırlatma Telegram mesajı gönderilemedi:', err);
    res.status(502).json({ error: 'send failed' });
  }
});

// Parola değiştirme (bkz. PLAN.md Aşama 28) — Zeynep kendi seçtiği bir
// parolaya geçebilsin istedi (eskiden SITE_PASSWORD sabit bir env
// değişkeniydi, değiştirmek Render panelinden elle yapılıp yeniden
// deploy gerektirirdi). Bu uç nokta BİLEREK auth middleware'inin
// İSTİSNA listesinde DEĞİL — yani sadece zaten giriş yapmış (geçerli
// oturum çerezi olan) biri çağırabilir; ayrıca mevcut parolayı da
// doğru bilmesi gerekiyor (açık bırakılmış bir oturumdan rastgele
// parola değiştirilemesin diye).
app.post('/api/change-password', express.json(), async (req, res) => {
  if (!AUTH_CONFIGURED) {
    res.status(503).json({ error: 'auth not configured' });
    return;
  }
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    res.status(400).json({ error: 'invalid input' });
    return;
  }
  const trimmedNew = newPassword.trim();
  if (trimmedNew.length < 10) {
    res.status(400).json({ error: 'new password too short' });
    return;
  }
  const activePassword = await getActivePassword();
  if (!timingSafeStringEqual(currentPassword, activePassword)) {
    res.status(401).json({ error: 'wrong current password' });
    return;
  }
  if (!UPSTASH_CONFIGURED) {
    res.status(503).json({ error: 'storage not configured' });
    return;
  }
  try {
    await redis('SET', 'auth:password', trimmedNew);
    passwordCache = { value: trimmedNew, at: Date.now() };
    // Diğer tüm oturumlar artık geçersiz (bkz. sessionKey); parolayı
    // değiştiren bu oturum açık kalsın diye çerezi yeni parolayla yenile.
    const expiresAt = Date.now() + SESSION_MAX_AGE_MS;
    res.cookie(SESSION_COOKIE, signSession(expiresAt, trimmedNew), {
      httpOnly: true,
      secure: req.secure,
      sameSite: 'lax',
      maxAge: SESSION_MAX_AGE_MS,
      path: '/',
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('[server] Parola değiştirilemedi:', err);
    res.status(502).json({ error: 'write failed' });
  }
});

// Çıkış yap (bkz. PLAN.md Aşama 19 madde 7) — oturum çerezi 30 gün
// süresizce hatırlanıyordu, manuel bir çıkış yolu yoktu. Bu uç nokta
// zaten oturum çerezi olan bir istekten çağrılır (auth middleware'i
// normal şekilde geçer), çerezi temizler.
app.post('/api/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ ok: true });
});

if (GCAL_SOURCES.length > 0) {
  // Zeynep birden fazla takvim (ör. ana takvim + "Dersler") ekleyebiliyor
  // (bkz. PLAN.md Aşama 31, gcal-sources.js) — istemci önce bu listeyi
  // çekip hangi takvimlerin yapılandırılı olduğunu (index + etiket)
  // öğreniyor, sonra her biri için ayrı bir `?cal=<index>` isteği atıyor.
  app.get('/api/calendars', (_req, res) => {
    res.json({ calendars: GCAL_SOURCES.map(({ index, label }) => ({ index, label })) });
  });

  app.get('/api/calendar.ics', async (req, res) => {
    const index = Number(req.query.cal) || 1;
    const source = GCAL_SOURCES.find((s) => s.index === index);
    if (!source) {
      res.status(404).end();
      return;
    }
    try {
      const upstream = await fetch(source.url, { signal: AbortSignal.timeout(10000) });
      if (!upstream.ok) {
        res.status(502).end();
        return;
      }
      const text = await upstream.text();
      res.type('text/calendar; charset=utf-8').send(text);
    } catch {
      res.status(502).end();
    }
  });
} else {
  console.warn('[server] GCAL_ICS_URL tanımlı değil — Google Calendar senkronizasyonu devre dışı kalacak.');
}

// Fotoğraf yükleme (bkz. PLAN.md Aşama 16) — Merak Konuları/Proje
// Fikirleri fotoğrafları artık localStorage'a base64 olarak gömülmüyor
// (kota dolup sessizce kaybolma riski, bkz. Aşama 15 madde 1); istemci
// önce compressImage() ile küçültüp buraya gönderiyor, biz de Cloudinary'ye
// yükleyip dönen kalıcı URL'i geri veriyoruz — localStorage'da sadece bu
// URL duruyor. API secret'ı hiçbir zaman istemciye gönderilmiyor, yükleme
// tamamen sunucu tarafında (Cloudinary Node SDK) yapılıyor.
//
// Ayrıca bir CRON_SECRET/paylaşımlı sır KONTROLÜ YOK — buna gerek yok,
// çünkü bu uç nokta artık (Aşama 17'deki site geneli oturum koruması
// sayesinde) zaten oturum çerezi olmadan hiç çağrılamıyor. Kalan tek
// koruma dosya boyutu sınırı (MAX_UPLOAD_BYTES) ve data:image/ önekinin
// doğrulanması — bunlar sır/kimlik doğrulama değil, girdi doğrulaması.
const MAX_UPLOAD_BYTES = 6 * 1024 * 1024; // 6 MB (base64 öncesi tahmini üst sınır)

app.post('/api/upload-image', express.json({ limit: '8mb' }), async (req, res) => {
  if (!CLOUDINARY_CONFIGURED) {
    res.status(503).json({ error: 'image storage not configured' });
    return;
  }
  const dataUrl = req.body?.image;
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    res.status(400).json({ error: 'invalid image' });
    return;
  }
  if (dataUrl.length > MAX_UPLOAD_BYTES) {
    res.status(413).json({ error: 'image too large' });
    return;
  }
  try {
    const result = await cloudinary.uploader.upload(dataUrl, {
      folder: 'muhendis-portal',
      resource_type: 'image',
    });
    res.json({ url: result.secure_url });
  } catch (err) {
    console.error('[server] Cloudinary yükleme hatası:', err);
    res.status(502).json({ error: 'upload failed' });
  }
});

// Merkezi durum depolama (bkz. PLAN.md Aşama 20) — kişisel içerik
// (Akademik Gelişim, Bir Şey Öğrendim, Günlük, Linkler, Yapılacak
// Projeler, Araştırılacak Konular, Şiir, Program Takvimi, profil vb.)
// artık tarayıcının localStorage'ı yerine burada, Upstash Redis'te TEK
// bir JSON belge olarak tutuluyor (`app:state` anahtarı) — cihazlar
// arası senkronizasyon bunu gerektiriyordu, localStorage cihaza özeldi.
//
// GÜNLÜK ŞİFRELEMESİ TAMAMEN İSTEMCİDE KALIYOR: bu uç nokta gönderilen/
// döndürülen JSON'u hiç yorumlamıyor, sadece opak bir blob olarak
// saklıyor. Günlük metinleri (`diaryEntries[].text`) buraya zaten
// AES-GCM ile şifrelenmiş (base64) halde geliyor — şifreleme/çözme hiç
// sunucuya uğramıyor (bkz. AppState.tsx, diaryCrypto.ts, Aşama 17).
//
// Basit "son yazan kazanır" (last-write-wins) modeli — eşzamanlı iki
// cihazdan aynı anda yapılan değişikliklerde biri diğerini ezebilir.
// Tek kullanıcılı bir araç için kabul edilebilir bir basitleştirme;
// gerçek bir merge/CRDT mekanizması bu aşamanın kapsamı dışında
// bırakıldı (bkz. PLAN.md).
const STATE_KEY = 'app:state';
const MAX_STATE_BYTES = 10 * 1024 * 1024; // 10 MB — cömert bir üst sınır

app.get('/api/state', async (_req, res) => {
  if (!UPSTASH_CONFIGURED) {
    res.status(503).json({ error: 'state storage not configured' });
    return;
  }
  try {
    const raw = await redis('GET', STATE_KEY);
    if (!raw) {
      res.json({ exists: false, state: null });
      return;
    }
    res.json({ exists: true, state: JSON.parse(raw) });
  } catch (err) {
    console.error('[server] Durum okunamadı:', err);
    res.status(502).json({ error: 'read failed' });
  }
});

app.put('/api/state', express.json({ limit: '10mb' }), async (req, res) => {
  if (!UPSTASH_CONFIGURED) {
    res.status(503).json({ error: 'state storage not configured' });
    return;
  }
  const state = req.body;
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    res.status(400).json({ error: 'invalid state' });
    return;
  }
  const serialized = JSON.stringify(state);
  if (serialized.length > MAX_STATE_BYTES) {
    res.status(413).json({ error: 'state too large' });
    return;
  }
  try {
    await redis('SET', STATE_KEY, serialized);
    res.json({ ok: true });
  } catch (err) {
    console.error('[server] Durum kaydedilemedi:', err);
    res.status(502).json({ error: 'write failed' });
  }
});

// Günlük Telegram bildirimi (bkz. PLAN.md Aşama 15, madde 5) — GitHub
// Actions'taki zamanlanmış bir workflow bu uç noktayı her gün tetikler
// (bkz. .github/workflows/daily-telegram-notify.yml). Paylaşımlı bir sır
// (CRON_SECRET) ile korunuyor; doğru başlık olmadan istek 401 alır.
//
// NOT (Aşama 20 sonrası güncel): kullanıcının kişisel verisi artık
// yukarıdaki `/api/state` ile sunucu tarafında (Upstash) da erişilebilir
// durumda — ileride bu bildirim kullanıcının GERÇEK eklediği program
// kayıtlarını da (sadece statik listeyi değil) raporlayacak şekilde
// genişletilebilir. Bu, Aşama 20'nin kapsamı dışında bırakıldı, PLAN.md'ye
// bir gelecek fikri olarak not edildi — şimdilik hâlâ SADECE statik
// "Yaklaşan Programlar" listesini (data.ts → PROGRAMS) raporluyor.
const UPCOMING_PROGRAMS = [
  { date: '15.09.2026', title: 'TÜBİTAK 2209-A · 2. dönem son başvuru', note: 'Proje önerisi, bütçe tablosu, danışman onayı' },
  { date: '02.10.2026', title: 'TEKNOFEST takım başvurusu', note: 'Kontrol ve otomasyon kategorisi' },
  { date: '20.11.2026', title: 'IEEE öğrenci sempozyumu · özet', note: '250 kelime özet, poster opsiyonel' },
  { date: '10.01.2027', title: 'TÜBİTAK 2242 lise/lisans yarışması', note: 'Ön kayıt açılışı' },
  { date: '01.03.2027', title: 'Erasmus+ staj başvuru dönemi', note: 'Dil belgesi ve transkript hazır olmalı' },
];

function parseDDMMYYYY(s) {
  const [d, m, y] = s.split('.').map(Number);
  return new Date(y, m - 1, d);
}

function daysLeftReal(dateStr) {
  const target = parseDDMMYYYY(dateStr);
  const today = new Date();
  const a = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const b = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

// Program Keşfi (bkz. PLAN.md Aşama 22 ek) — Ollama'nın "son başvuru
// tarihi" çıkarımı (analyzeDiscoveredProgram) küçük bir modelle (8B)
// güvenilmez çıktı; birçok gerçek sonuçta (ör. "TÜBİTAK 2209-A ... 13
// Ekim 2025 ve 12 Kasım 2025 tarihleri arasında") tarih hiç çıkarılamadı,
// bu yüzden geçmiş/bitmiş sonuçlar deadline=null olarak süresiz gösterildi.
// Ollama'ya "güncel mi geçmiş mi" diye sorup daha karmaşık bir 4. satır
// eklemek de denendi — model bu bileşik yargıda tutarsız çıktı (aynı
// örnek farklı çalıştırmalarda EVET/GÜNCEL ↔ HAYIR/GEÇMİŞ arası savruldu,
// hatta gerçekten güncel bir örneği yanlışlıkla "geçmiş" işaretledi).
// Bunun yerine BASİT VE DETERMİNİSTİK bir ikinci sinyal kullanılıyor:
// başlık+snippet'te geçen en YÜKSEK yıl (20xx) bugünün yılından KÜÇÜKSE,
// metindeki HER tarih referansı geçmişte demektir — sonuç muhtemelen
// bitmiş/geçmiş bir döneme ait. Gerçek verideki 111 "tarihsiz ama
// alakalı" sonuç üzerinde denendi: 21'i doğru şekilde geçmiş olarak
// yakalandı (TEKNOFEST2024, "2209-A ... 2025" gibi), hiçbiri (yıl
// belirtilmeyen veya güncel/gelecek yıl içeren) yanlışlıkla elenmedi.
const YEAR_RE = /(?<!\d)(20\d{2})(?!\d)/g;
function maxMentionedYear(text) {
  const matches = String(text || '').match(YEAR_RE);
  if (!matches) return null;
  return Math.max(...matches.map(Number));
}
function isStaleByYear(item) {
  const y = maxMentionedYear(`${item.title || ''} ${item.snippet || ''}`);
  return y !== null && y < new Date().getFullYear();
}

// PLAN.md Aşama 30: eski sonuçlar listede hiç silinmeden birikiyor, bu da
// gerçekten yeni/iyi bulunan sonuçların eskilerin arasında gözden kaçmasına
// yol açıyordu. Bir sonuç "relevant" olarak işaretlenip listeye girdikten
// (filteredAt) bir hafta sonra artık burada gösterilmiyor — ayrı bir
// temizleme/cron işine gerek yok, isStaleByYear'daki gibi okuma anında elenir.
const DISCOVER_LIST_TTL_MS = 7 * 24 * 60 * 60 * 1000;
function isExpiredFromList(item) {
  const addedAt = item.filteredAt || item.foundAt;
  if (!addedAt) return false;
  const addedTime = new Date(addedAt).getTime();
  if (Number.isNaN(addedTime)) return false;
  return Date.now() - addedTime > DISCOVER_LIST_TTL_MS;
}

function buildDailyMessage() {
  const upcoming = UPCOMING_PROGRAMS.map((p) => ({ ...p, left: daysLeftReal(p.date) }))
    .filter((p) => p.left >= 0)
    .sort((a, b) => a.left - b.left);

  const todayStr = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
  const lines = [`📅 ${todayStr}`, ''];

  if (upcoming.length === 0) {
    lines.push('Yaklaşan bir program hatırlatması yok.');
  } else {
    lines.push('Yaklaşan programlar:');
    for (const p of upcoming.slice(0, 5)) {
      const leftText = p.left === 0 ? 'bugün' : `${p.left} gün kaldı`;
      lines.push(`• ${p.title} — ${leftText}\n  ${p.note}`);
    }
  }
  return lines.join('\n');
}

async function sendTelegramMessage(text) {
  const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Telegram API ${res.status}`);
}

app.post('/api/notify/daily', express.json(), async (req, res) => {
  if (!CRON_SECRET || !timingSafeStringEqual(req.get('X-Cron-Secret') || '', CRON_SECRET)) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) {
    res.status(503).json({ error: 'telegram not configured' });
    return;
  }
  try {
    const message = buildDailyMessage();
    await sendTelegramMessage(message);
    res.json({ ok: true });
  } catch (err) {
    console.error('[server] Telegram bildirimi gönderilemedi:', err);
    res.status(502).json({ error: 'telegram send failed' });
  }
});

// Program Keşfi — Otomatik Arama (bkz. PLAN.md Aşama 11). GitHub
// Actions'taki haftalık bir workflow (bkz.
// .github/workflows/discover-programs.yml) CRON_SECRET korumalı
// /api/discover/scan uç noktasını tetikler; sunucu her anahtar kelime
// için SerpApi'de arama yapar, daha önce görülmeyen sonuçları Upstash
// Redis'e "filtrelenmedi" durumuyla kaydeder. Profil filtresi (Ollama)
// BURADA UYGULANMAZ — Aşama 12'deki gecikmeli özetleme kuyruğuyla aynı
// mantıkla, uygulama Ollama'nın erişilebilir olduğu bir cihazda
// açıldığında istemci tarafında yapılır (bkz. AppState.tsx,
// classifyProgramRelevance). Bu yüzden Telegram bildirimi de tarama
// anında değil, filtreleme tamamlanınca (mark-filtered uç noktasından)
// gönderiliyor.
const DISCOVER_KEYWORDS = [
  // 1. Hackathon'lar (resmi/kurumsal kaynaklı)
  { keyword: 'TÜBİTAK hackathon', category: 'hackathon' },
  { keyword: 'T3 Vakfı hackathon', category: 'hackathon' },
  { keyword: 'T3 AI Creathon', category: 'hackathon' },
  { keyword: 'Sanayi Bakanlığı hackathon', category: 'hackathon' },
  { keyword: 'Ulaştırma Bakanlığı hackathon', category: 'hackathon' },
  { keyword: 'kamu hackathon Türkiye', category: 'hackathon' },
  { keyword: 'üniversite hackathon mühendislik 2026', category: 'hackathon' },
  { keyword: 'Deneyap hackathon', category: 'hackathon' },
  // 2. TÜBİTAK lisans/öğrenci programları
  { keyword: 'TÜBİTAK 2209-A', category: 'tubitak' },
  { keyword: 'TÜBİTAK 2209-B', category: 'tubitak' },
  { keyword: 'TÜBİTAK STAR programı', category: 'tubitak' },
  { keyword: 'TÜBİTAK 2242', category: 'tubitak' },
  { keyword: 'TÜBİTAK lisans araştırma projesi başvuru', category: 'tubitak' },
  { keyword: 'TÜBİTAK öğrenci proje yarışması 2026/2027', category: 'tubitak' },
  // 3. Teknofest — yeni kategoriler
  { keyword: 'Teknofest yeni kategori 2027', category: 'teknofest' },
  { keyword: 'Teknofest başvuru kategorileri', category: 'teknofest' },
  { keyword: 'Teknofest kontrol otomasyon', category: 'teknofest' },
  { keyword: 'Teknofest insansız hava aracı', category: 'teknofest' },
  { keyword: 'Teknofest robot yarışması', category: 'teknofest' },
  { keyword: 'Teknofest yapay zeka yarışması', category: 'teknofest' },
  // 4. Staj/mühendislik ilanları (profil filtreli — gecikmeli kuyrukta elenir)
  { keyword: 'mekatronik mühendisliği stajyer ilanı', category: 'staj' },
  { keyword: 'gömülü sistemler stajyer 3. sınıf', category: 'staj' },
  { keyword: 'kontrol sistemleri stajyer mühendis', category: 'staj' },
  { keyword: 'elektrik elektronik mühendisliği stajyer ilanı Türkiye', category: 'staj' },
  { keyword: 'robotik/otomasyon stajyer öğrenci', category: 'staj' },
  { keyword: 'Baykar stajyer mühendis', category: 'staj' },
  { keyword: 'ASELSAN stajyer mühendis', category: 'staj' },
  { keyword: 'TÜBİTAK SAGE/BİLGEM stajyer', category: 'staj' },
];

const SERPAPI_QUOTA_BUFFER = 20; // bu kadar sorgu kalınca tarama erken durur

async function redis(...args) {
  const res = await fetch(UPSTASH_REDIS_REST_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${UPSTASH_REDIS_REST_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(`Upstash hatası: ${data.error || res.status}`);
  return data.result;
}

async function redisHGetAll(key) {
  const flat = (await redis('HGETALL', key)) || [];
  const items = [];
  for (let i = 0; i < flat.length; i += 2) {
    try {
      items.push(JSON.parse(flat[i + 1]));
    } catch {
      // bozuk bir kayıt varsa atla, tüm listeyi çökertmesin
    }
  }
  return items;
}

function programId(link) {
  return createHash('sha1').update(link).digest('hex').slice(0, 16);
}

async function serpapiRemainingSearches() {
  const res = await fetch(`https://serpapi.com/account.json?api_key=${SERPAPI_KEY}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`SerpApi account.json ${res.status}`);
  const data = await res.json();
  return typeof data.total_searches_left === 'number' ? data.total_searches_left : 0;
}

async function serpapiSearch(keyword) {
  const url = `https://serpapi.com/search.json?engine=google&q=${encodeURIComponent(keyword)}&num=5&hl=tr&gl=tr&api_key=${SERPAPI_KEY}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`SerpApi search.json ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.organic_results) ? data.organic_results : [];
}

app.post('/api/discover/scan', express.json(), async (req, res) => {
  if (!CRON_SECRET || !timingSafeStringEqual(req.get('X-Cron-Secret') || '', CRON_SECRET)) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  if (!DISCOVER_CONFIGURED) {
    res.status(503).json({ error: 'discovery not configured' });
    return;
  }
  let remaining;
  try {
    remaining = await serpapiRemainingSearches();
  } catch (err) {
    console.error('[server] SerpApi kota kontrolü başarısız:', err);
    res.status(502).json({ error: 'quota check failed' });
    return;
  }
  let keywordsScanned = 0;
  let newItems = 0;
  let errors = 0;
  for (const { keyword, category } of DISCOVER_KEYWORDS) {
    if (remaining <= SERPAPI_QUOTA_BUFFER) break;
    // Tek bir anahtar kelimenin veya tek bir Redis çağrısının başarısız
    // olması (ör. geçici bir ağ zaman aşımı) tüm taramayı iptal etmesin —
    // o kelimeyi/sonucu atlayıp devam et, kalan kelimeler yine de taransın.
    let results;
    try {
      results = await serpapiSearch(keyword);
      remaining -= 1;
      keywordsScanned += 1;
    } catch (err) {
      console.error(`[server] SerpApi araması başarısız (${keyword}):`, err);
      errors += 1;
      continue;
    }
    for (const r of results) {
      if (!r.link || !r.title) continue;
      try {
        const id = programId(r.link);
        const seen = await redis('SISMEMBER', 'discover:seen', id);
        if (seen) continue;
        await redis('SADD', 'discover:seen', id);
        await redis('HSET', 'discover:items', id, JSON.stringify({
          id,
          title: r.title,
          link: r.link,
          snippet: r.snippet || '',
          keyword,
          category,
          foundAt: new Date().toISOString(),
          status: 'unfiltered',
          deadline: null,
          description: null,
          dismissed: false,
        }));
        newItems += 1;
      } catch (err) {
        console.error(`[server] Upstash yazma hatası (${r.link}):`, err);
        errors += 1;
      }
    }
  }
  res.json({ ok: true, keywordsScanned, newItems, errors, deferred: keywordsScanned < DISCOVER_KEYWORDS.length });
});

app.get('/api/discover/pending', async (_req, res) => {
  if (!DISCOVER_CONFIGURED) {
    res.status(503).json({ error: 'discovery not configured' });
    return;
  }
  try {
    const items = await redisHGetAll('discover:items');
    res.json({ items: items.filter((it) => it.status === 'unfiltered') });
  } catch (err) {
    console.error('[server] Bekleyen keşif sonuçları okunamadı:', err);
    res.status(502).json({ error: 'read failed' });
  }
});

app.get('/api/discover/relevant', async (_req, res) => {
  if (!DISCOVER_CONFIGURED) {
    res.status(503).json({ error: 'discovery not configured' });
    return;
  }
  try {
    const items = await redisHGetAll('discover:items');
    // Son başvuru tarihi geçmiş sonuçlar burada elenir (bkz. PLAN.md
    // Aşama 19 madde 2) — böylece sayfa/widget her zaman güncel kalır,
    // ayrı bir temizleme işi/cron'a gerek yok. Tarihi bilinmeyen (deadline
    // null) sonuçlar, metinde geçen en yeni yıl bugünün yılından eskiyse
    // (bkz. isStaleByYear, Aşama 22 ek) yine elenir; hiç yıl geçmiyorsa
    // (gerçekten süresiz/rutin bir program olabilir) gösterilmeye devam eder.
    const relevant = items
      .filter((it) => it.status === 'relevant' && !it.dismissed)
      .filter((it) => (it.deadline ? daysLeftReal(it.deadline) >= 0 : !isStaleByYear(it)))
      .filter((it) => !isExpiredFromList(it))
      .sort((a, b) => (a.foundAt < b.foundAt ? 1 : -1));
    res.json({ items: relevant });
  } catch (err) {
    console.error('[server] Alakalı keşif sonuçları okunamadı:', err);
    res.status(502).json({ error: 'read failed' });
  }
});

const TELEGRAM_MAX_CHARS = 3500; // Telegram'ın 4096 sınırının altında güvenli bir pay

function buildDiscoveryMessages(items) {
  const itemTexts = items.map((it) => `• ${it.title}\n  ${it.description || it.snippet}\n  ${it.link}`);
  const chunks = [];
  let current = [];
  let currentLen = 0;
  for (const text of itemTexts) {
    const addedLen = text.length + 2;
    if (current.length > 0 && currentLen + addedLen > TELEGRAM_MAX_CHARS) {
      chunks.push(current);
      current = [];
      currentLen = 0;
    }
    current.push(text);
    currentLen += addedLen;
  }
  if (current.length > 0) chunks.push(current);

  return chunks.map((chunk, i) => {
    const header = chunks.length > 1
      ? `🔎 Yeni ilgili program/ilan (${i + 1}/${chunks.length}, toplam ${items.length}):`
      : `🔎 ${items.length} yeni ilgili program/ilan bulundu:`;
    return [header, '', ...chunk].join('\n\n');
  });
}

app.post('/api/discover/mark-filtered', express.json({ limit: '1mb' }), async (req, res) => {
  if (!DISCOVER_CONFIGURED) {
    res.status(503).json({ error: 'discovery not configured' });
    return;
  }
  const results = Array.isArray(req.body?.results) ? req.body.results : [];
  if (results.length === 0) {
    res.json({ ok: true, marked: 0, notified: 0 });
    return;
  }
  try {
    const toNotify = [];
    for (const { id, relevant, deadline, description } of results) {
      if (typeof id !== 'string') continue;
      const raw = await redis('HGET', 'discover:items', id);
      if (!raw) continue;
      const item = JSON.parse(raw);
      if (item.status !== 'unfiltered') continue; // zaten işlenmiş, tekrar bildirim gitmesin
      item.status = relevant ? 'relevant' : 'rejected';
      item.filteredAt = new Date().toISOString();
      item.deadline = typeof deadline === 'string' ? deadline : null;
      item.description = typeof description === 'string' ? description : null;
      await redis('HSET', 'discover:items', id, JSON.stringify(item));
      // /api/discover/relevant'ta zaten elenecek (bkz. isStaleByYear)
      // geçmiş bir sonuç için Telegram bildirimi göndermenin anlamı yok.
      const stale = item.deadline ? daysLeftReal(item.deadline) < 0 : isStaleByYear(item);
      if (relevant && !stale) toNotify.push(item);
    }
    if (toNotify.length > 0 && TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
      // Telegram mesaj başına ~4096 karaktere izin veriyor — normal
      // koşulda (haftada birkaç yeni sonuç) tek mesaja rahatça sığar, ama
      // büyük bir ilk yükleme/birikmiş kuyruk durumunda tek mesaj bu
      // sınırı aşıp Telegram API'sinden 400 hatası alabilir (gerçek testte
      // 113 sonuçla başımıza geldi). Bu yüzden gerektiğinde birkaç mesaja
      // bölünüyor — yine de "her sonuç ayrı mesaj" spam'inden kaçınılıyor,
      // sadece limити aşan büyük bir toplu bildirim birkaç parçaya ayrılıyor.
      for (const message of buildDiscoveryMessages(toNotify)) {
        try {
          await sendTelegramMessage(message);
        } catch (err) {
          console.error('[server] Program Keşfi Telegram bildirimi gönderilemedi:', err);
        }
      }
    }
    res.json({ ok: true, marked: results.length, notified: toNotify.length });
  } catch (err) {
    console.error('[server] Filtreleme sonuçları işlenemedi:', err);
    res.status(502).json({ error: 'mark failed' });
  }
});

app.post('/api/discover/dismiss', express.json(), async (req, res) => {
  if (!DISCOVER_CONFIGURED) {
    res.status(503).json({ error: 'discovery not configured' });
    return;
  }
  const id = req.body?.id;
  if (typeof id !== 'string') {
    res.status(400).json({ error: 'invalid id' });
    return;
  }
  try {
    const raw = await redis('HGET', 'discover:items', id);
    if (raw) {
      const item = JSON.parse(raw);
      item.dismissed = true;
      await redis('HSET', 'discover:items', id, JSON.stringify(item));
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('[server] Keşif sonucu gizlenemedi:', err);
    res.status(502).json({ error: 'dismiss failed' });
  }
});

app.use(express.static(path.join(__dirname, 'dist')));

// Tanımlanmamış /api/* yolları (ör. /api/ollama/*) SPA fallback'ine değil,
// gerçek bir 404'e düşsün — yoksa istemci tarafındaki "res.ok" kontrolleri
// yanlışlıkla index.html'i başarılı bir API yanıtı sanabilir.
app.use('/api', (_req, res) => res.status(404).end());

// Hash tabanlı routing kullanıldığı için (#growth, #learn/0 gibi) gerçek
// bir SPA fallback'e ihtiyaç yok — her yol zaten aynı index.html'i
// yüklüyor — ama doğrudan "/" dışı bir yola gidilirse diye güvenlik ağı.
// NOT: Express 5'te bare '*' artık geçersiz bir rota deseni — path-to-regexp
// v8, adlandırılmış bir joker ister (bkz. Express 5 migration notları).
app.get('/*splat', (_req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Mühendis Gelişim Portalı ${PORT} portunda çalışıyor.`);
});

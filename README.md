<div align="center">

<img src="public/icons/icon-512.png" width="140" alt="Knight Arena"/>

# ⚔️ آینهٔ برادر — نبرد در ناخودآگاه
### Knight Arena

بازی اکشن سه‌بعدی مبارزه با شمشیر — ساخته‌شده با Three.js، منتشرشده برای ویندوز (Electron) و اندروید

[دانلود نسخه ویندوز](https://github.com/khafanaghareza-cell/KnightArena/releases/download/v2.0.0/KnightArena-2.0.0.exe) · [دانلود نسخه اندروید (APK)](https://github.com/khafanaghareza-cell/KnightArena/releases/download/v2.0.0/KnightArena-2.0.0.apk) · [همهٔ نسخه‌ها](https://github.com/khafanaghareza-cell/KnightArena/releases)

</div>

---

## 📖 داستان

در عمق **ناخودآگاه**، آینه‌ای فروزان منتظر توست. برادرِ گم‌شده را در آن می‌بینی — اما این بار نه به‌عنوان یادگار، بلکه به‌عنوان **حریف**. اول باید موج‌های سایه‌های ناخودآگاه را شکست بدهی و سپس در دوئل نهایی، با برادرت روبه‌رو شوی.

## 🎮 گیم‌پلی

- **مبارزهٔ شمشیری سه‌بعدی** با سیستم حمله، دفاع (بلوک) و جاخالی (Dodge)
- **موج‌های دشمن** (Wave Director) که هر موج سخت‌تر می‌شوند
- **باس نهایی: «برادر»** — دوئل پایانی داستان‌محور
- **انواع سلاح‌ها** با ترتیب باز شدن (Weapon Order)
- **راوی و جریان داستان** (Story Director) بین مراحل
- **جلوه‌های بصری و صوتی** + موسیقی منو و محیط نبرد
- **کنترل موبایل** با جوی‌استیک مجازی و دکمه‌های لمسی

## 🕹 کنترل‌ها

### دسکتاپ
| عمل | کلید |
|---|---|
| حرکت | `W` `A` `S` `D` |
| حمله | کلیک چپ ماوس |
| دفاع (بلوک) | نگه‌داشتن کلیک راست |
| جاخالی | `Space` |
| دوربین | حرکت ماوس |

### موبایل
جوی‌استیک مجازی سمت چپ برای حرکت، کشیدن روی صفحه برای دوربین، دکمه‌های حمله / دفاع / جاخالی سمت راست.

## 📥 نصب

| فایل | پلتفرم | توضیح |
|---|---|---|
| [`KnightArena-2.0.0.exe`](https://github.com/khafanaghareza-cell/KnightArena/releases/download/v2.0.0/KnightArena-2.0.0.exe) | ویندوز x64 | Portable — بدون نیاز به نصب |
| [`KnightArena-2.0.0.apk`](https://github.com/khafanaghareza-cell/KnightArena/releases/download/v2.0.0/KnightArena-2.0.0.apk) | اندروید | اجازهٔ «نصب از منابع ناشناس» لازم است |

## 🛠 اجرا از سورس

```bash
git clone https://github.com/khafanaghareza-cell/KnightArena.git
cd KnightArena
npm install
npm start        # اجرای دسکتاپ با Electron
npm run dist     # ساخت exe ویندوز (خروجی در dist/)
node server.js   # اجرا در مرورگر از طریق سرور محلی
```

> بازی به‌دلیل استفاده از import maps از طریق `file://` کار نمی‌کند؛ از Electron یا سرور محلی استفاده کنید.

## 🧰 تکنولوژی‌ها

| ابزار | نقش |
|---|---|
| [Three.js](https://threejs.org/) | رندر سه‌بعدی WebGL، بارگذاری مدل‌های GLB |
| [Electron](https://www.electronjs.org/) | پوستهٔ دسکتاپ ویندوز + سرور HTTP داخلی |
| [electron-builder](https://www.electron.build/) | ساخت خروجی Portable exe |
| Node.js | سرور محلی برای اجرای مرورگری |
| Android SDK | ساخت APK اندروید |

## 🙏 Credits

- **موتور رندر:** [Three.js](https://github.com/mrdoob/three.js) — MIT License © mrdoob و مشارکت‌کنندگان
- **پوستهٔ دسکتاپ:** [Electron](https://github.com/electron/electron) — MIT License © OpenJS Foundation
- **ساخت پکیج ویندوز:** [electron-builder](https://github.com/electron-userland/electron-builder) — MIT License
- **موسیقی:** بدون موسیقی هم بازی کامل کار می‌کند؛ برای موسیقی اختصاصی فایل‌های `menu.mp3` و `lobby.mp3` را در `public/music/` بگذارید (نسخهٔ پیش‌فرض، موسیقی ساخته‌شدهٔ خودِ بازی بدون کپی‌رایت است)
- **توسعه و طراحی بازی:** Knight Arena Team

## 📄 لایسنس

[ISC](https://github.com/khafanaghareza-cell/KnightArena/blob/main/package.json)

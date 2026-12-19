# repo-recap

GitHub repo'ning bir kuni, haftasi, oyi yoki yili rasmlarda: **umumiy**, **kim nima qildi**, **ish sifati**, **xronika** (oy va yil), **yo'ldagi ishlar** (hali merge bo'lmagan ish) va **AI**.
Portret 1080×1350 (2× sifatda), qorong'i tema. Telefon ekrani va jamoa chati uchun.

[English](README.md)

| Umumiy | Kim nima qildi | Ish sifati |
| --- | --- | --- |
| ![Umumiy](examples/uz/01-overview.png) | ![Kim nima qildi](examples/uz/02-team.png) | ![Ish sifati](examples/uz/03-health.png) |

| Yo'ldagi ishlar | Yil xronikasi | AI |
| --- | --- | --- |
| ![Yo'ldagi ishlar](examples/uz/05-inflight.png) | ![Yil xronikasi](examples/uz/year/04-timeline.png) | ![AI](examples/uz/06-ai.png) |

Rasmlar soxta ma'lumotdan chizilgan: [hafta](examples/fixture.json), [yil](examples/fixture-year.json).

## Tez boshlash

Repo clone'i ichida:

```bash
npx --allow-git=all github:mradkhh/repo-recap
```

Boshqa davrlar:

```bash
npx --allow-git=all github:mradkhh/repo-recap --period day                      # bugun
npx --allow-git=all github:mradkhh/repo-recap --period month                    # shu oy, 1-sanadan
npx --allow-git=all github:mradkhh/repo-recap --period year --from 2025-01-01   # o'tgan yil
```

Rasmlar, `recap.json` va `recap.html` papkaga yoziladi: hafta — `.recap/<dushanba>/`, kun — `.recap/day-2026-12-19/`, oy — `.recap/month-2026-12/`, yil — `.recap/year-2026/`. `.recap/`ni `.gitignore`ga qo'shing.

Kerak bo'ladi:

- Node.js 22 yoki yangiroq.
- `git` va GitHub'dagi `origin` remote.
- [GitHub CLI](https://cli.github.com/), login qilingan (`gh auth login`).
- Chrome, Chromium yoki Edge. Bo'lmasa, bir marta `npx playwright install chromium` ishga tushiring.
- Ixtiyoriy: [Claude Code](https://claude.com/claude-code) (`claude`). U mavzu qatorlarini yozadi va token raqamlarini beradi.

## Rasmlarda nima bor

**1 — Umumiy.** Merge bo'lgan PR'lar, commit'lar, ochilgan va yopilgan issue'lar, qo'shilgan va o'chirilgan qatorlar, o'zgargan fayllar. Keyin: commit turlari (Conventional Commits), eng ko'p o'zgargan papkalar, kunlik commit'lar, label bo'yicha yopilgan issue'lar, yangi migratsiya, ADR va test fayllari. Badge oxirgi relizni ko'rsatadi.

**2 — Kim nima qildi.** Har muallifga bitta karta (uchtagacha): PR, commit, ochgan issue, qator, mavzu. Ostida har mavzuga bitta qator. Mavzu — bitta issue'ni yoki bitta ota issue'ni yopadigan PR'lar guruhi. Qisqa matnni Claude Code PR sarlavhalaridan yozadi (`claude -p`). U bo'lmasa, issue sarlavhasi ishlatiladi.

**3 — Ish sifati.** PR median vaqti (ochildi → merge, p90 bilan), boshqa odam review'isiz merge ulushi, davr oxirida ochiq issue'lar (backlog) va yangi mualliflar. Faollik xaritasi: hafta kuni × soat (kun davrida — soatlik ustunlar). PR hajmi (S / M / L / XL) va rekordlar: eng faol kun, eng uzun seriya, eng katta va eng uzoq PR. Pastda **xulosalar**: nima yaxshi (✓) va nimani kuchaytirish kerak (!). Xulosalar qat'iy qoidalardan chiqadi, LLM'siz — quyidagi jadvalga qarang.

**4 — Xronika** (faqat oy va yil). Oyda har hafta, yilda har oy bitta qator: commit, PR va shu bo'lakning eng katta 1–2 mavzusi. Yuqorida eng faol hafta/oy, eng uzun seriya va eng faol kun.

**5 — Yo'ldagi ishlar** (faqat davr bugun tugasa). Branch'ga hali tushmagan ish:
- **Yetkazish yo'li** — `stages` zanjiri (masalan `dev → beta → main`): har branch oxirgi marta qachon o'zgargani va keyingisini nima kutayotgani. Tree'lar teng bo'lsa — «teng», squash relizdan keyin ham.
- **Ochiq PR'lar** (draft ham): qator, yoshi, davrdagi commit'lar. Eng faollari ro'yxatda.
- **PR'siz branch'lar** — davrda o'zgargan, PR'i yo'q branch'lar. Merge bo'lgan yoki yopilgan PR'i bor branch chiqmaydi.
- **Kim nimada ishlayapti** — har odamning davrdagi commit'lari (har commit bir marta) va ochiq PR'lari.

Bu raqamlar alohida turadi: qolgan rasmlar faqat merge bo'lgan ishni sanaydi.

**6 — AI.** Shu repo'dagi lokal Claude Code sessiyalaridan modellar bo'yicha tokenlar. Kesh ulushi, sessiya va subagent soni. Anthropic API ro'yxat narxidagi qiymat. AI `Co-Authored-By` trailer'i bor commit'lar ulushi, muallif va model bo'yicha. Davrda AI ma'lumoti bo'lmasa, bu rasm chizilmaydi.

## Raqamlar qanday sanaladi

- **Davr** (`--period`) — `week` (default): dushanbadan bugungacha, o'tgan hafta uchun yakshanbagacha. `day`: bitta kun. `month` va `year`: `--from` oyi yoki yilining 1-kunidan oxirigacha yoki bugungacha. `--to` doim ustun. Kunlar sizning vaqt zonangizda (`--tz`).
- **Uzun davr** — GitHub bir so'rovga ko'pi bilan 1000 natija beradi, shuning uchun oydan uzun davr oyma-oy so'raladi.
- **Branch** — remote'ning default branch'i yoki `--ref`. Faqat uning first-parent tarixi sanaladi.
- **Qatorlar** — davrning diff'i, avtomatik fayllarsiz: lock fayllar, snapshot'lar, `dist/`, `*.gen.*`. Ular alohida ko'rsatiladi.
- **Mualliflar** — PR muallifining GitHub login'i bo'yicha. PR'siz push qilingan commit shu ismli PR muallifiga qo'shiladi. Bot'lar jamoa rasmiga chiqmaydi, lekin ularning ishi jami raqamlarda bor.
- **Reliz badge** — oxirgi GitHub release. `--prod <branch>` berilsa, badge prod branch va o'qilgan branch tree'larini solishtiradi. Tree'lar teng bo'lsa, hammasi reliz bo'lgan. Bu squash merge'dan keyin ham to'g'ri ishlaydi.
- **Tokenlar** — `~/.claude/projects/**/*.jsonl` fayllaridan. Sessiya papkasi repo'ning asosiy checkout'i ichida yoki `aiPaths`da bo'lsa, u shu repo'niki. Har javob bir marta sanaladi. Cloud sessiyalar (claude.ai/code) diskda yo'q, ular sanalmaydi.

## Xulosa qoidalari

| Xulosa | Qachon |
| --- | --- |
| ! PR'lar sekin merge bo'lyapti | PR median > 48 soat (3+ PR) |
| ✓ PR'lar tez merge bo'ladi | PR median < 24 soat |
| ! Review'siz merge | PR'larning > 50% boshqa odam review'isiz |
| ! PR'lar juda katta | PR'larning > 20% 1000+ qator |
| ! Revert | kamida bitta `Revert …` commit (10+ commit) |
| ! Tuzatish ko'p | commit'larning > 40% `fix` |
| ! / ✓ Test | o'zgargan test fayli / kod fayli < 0,2 yoki > 0,5 |
| ! Bilim bitta odamda | bitta odam commit'larning > 70% (2+ odam) |
| ! Ortiqcha yuklama | commit'larning > 25% tunda (22–06) yoki dam olish kuni |
| ! / ✓ Backlog | davr oxirida ochiq issue ko'paydi yoki kamaydi |
| ! Eski PR'lar | 14 kundan ortiq ochiq PR (davr bugun tugasa) |
| ! Navbat kutyapti | o'zgarish keyingi bosqichni (beta, main) 3 kundan ortiq kutyapti |
| ! Katta ochiq PR | 5000+ qatorli PR 14 kundan ortiq ochiq |
| ✓ Seriya, yangi muallif, kod tozalandi | 5+ kun ketma-ket commit; yangi muallif; o'chirilgan qator qo'shilgandan ko'p |

Rasmda ko'pi bilan 5 ta xulosa: avval ogohlantirishlar, kamida bitta yaxshi xulosa qoladi. Chegaralarni `.recap.json` → `insights` o'zgartiradi (kalitlar [inglizcha README'da](README.md#settings-file)).

## Jamoa tokenlari

Har jamoadosh o'z mashinasining tokenlarini eksport qiladi:

```bash
npx --allow-git=all github:mradkhh/repo-recap --ai-export mira.json
```

Faylda faqat model bo'yicha jami raqamlar, sessiya va subagent soni bor. Prompt, kod yoki fayl nomlari yo'q. Recap'ni chizadigan odam fayllarni qo'shadi:

```bash
npx --allow-git=all github:mradkhh/repo-recap --ai mira.json --ai leo.json
```

Eksport bermagan jamoadosh uchun AI rasmida faqat commit trailer'lari ko'rinadi.

## Parametrlar

`npx --allow-git=all github:mradkhh/repo-recap --help` to'liq ro'yxatni ko'rsatadi. Asosiylari:

```text
--period <day|week|month|year>   davr (default week)
--from, --to <YYYY-MM-DD>   davr boshi va oxiri
--data <recap.json>         saqlangan ma'lumotni qayta chizish, tarmoqsiz
--lang <uz|en>              rasm tili (default uz)
--prod <branch>             reliz badge uchun prod branch
--no-llm                    mavzu qatorlari claude -p'siz
--ai, --ai-export           jamoa tokenlari (yuqoriga qarang)
```

Qatorni o'zgartirish uchun `recap.json`ni tahrirlang va `--data` bilan qayta chizing.

## Sozlamalar fayli

Repo ildizida `.recap.json`. Kalitlar va misol [inglizcha README'da](README.md#settings-file).

## Maxfiylik

Hammasi sizning mashinangizda ishlaydi. Recap git'ni, `gh` orqali GitHub API'ni va lokal Claude Code transcript'larini o'qiydi. Transcript'lardan faqat jami raqamlar olinadi. `claude -p` ishlasa, davrdagi PR va issue sarlavhalari mavzu qatorlarini yozish uchun Claude'ga yuboriladi. Buni o'chirish uchun `--no-llm`.

## Litsenziya

[MIT](LICENSE)

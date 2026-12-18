# repo-recap

GitHub repo'ning bir haftasi uchta rasmda: **umumiy**, **kim nima qildi** va **AI**.
Portret 1080×1350 (2× sifatda), qorong'i tema. Telefon ekrani va jamoa chati uchun.

[English](README.md)

| Umumiy | Kim nima qildi | AI |
| --- | --- | --- |
| ![Umumiy](examples/uz/01-overview.png) | ![Kim nima qildi](examples/uz/02-team.png) | ![AI](examples/uz/03-ai.png) |

Rasmlar [soxta ma'lumotdan](examples/fixture.json) chizilgan.

## Tez boshlash

Repo clone'i ichida:

```bash
npx --allow-git=all github:mradkhh/repo-recap
```

Rasmlar, `recap.json` va `recap.html` `.recap/<dushanba>/` papkasiga yoziladi. `.recap/`ni `.gitignore`ga qo'shing.

Kerak bo'ladi:

- Node.js 22 yoki yangiroq.
- `git` va GitHub'dagi `origin` remote.
- [GitHub CLI](https://cli.github.com/), login qilingan (`gh auth login`).
- Chrome, Chromium yoki Edge. Bo'lmasa, bir marta `npx playwright install chromium` ishga tushiring.
- Ixtiyoriy: [Claude Code](https://claude.com/claude-code) (`claude`). U mavzu qatorlarini yozadi va token raqamlarini beradi.

## Rasmlarda nima bor

**1 — Umumiy.** Merge bo'lgan PR'lar, commit'lar, ochilgan va yopilgan issue'lar, qo'shilgan va o'chirilgan qatorlar, o'zgargan fayllar. Keyin: commit turlari (Conventional Commits), eng ko'p o'zgargan papkalar, kunlik commit'lar, label bo'yicha yopilgan issue'lar, yangi migratsiya, ADR va test fayllari. Badge oxirgi relizni ko'rsatadi.

**2 — Kim nima qildi.** Har muallifga bitta karta (uchtagacha): PR, commit, ochgan issue, qator, mavzu. Ostida har mavzuga bitta qator. Mavzu — bitta issue'ni yoki bitta ota issue'ni yopadigan PR'lar guruhi. Qisqa matnni Claude Code PR sarlavhalaridan yozadi (`claude -p`). U bo'lmasa, issue sarlavhasi ishlatiladi.

**3 — AI.** Shu repo'dagi lokal Claude Code sessiyalaridan modellar bo'yicha tokenlar. Kesh ulushi, sessiya va subagent soni. Anthropic API ro'yxat narxidagi qiymat. AI `Co-Authored-By` trailer'i bor commit'lar ulushi, muallif va model bo'yicha. Haftada AI ma'lumoti bo'lmasa, bu rasm chizilmaydi.

## Raqamlar qanday sanaladi

- **Hafta** — dushanbadan bugungacha. O'tgan hafta uchun yakshanbagacha. Kunlar sizning vaqt zonangizda (`--tz`).
- **Branch** — remote'ning default branch'i yoki `--ref`. Faqat uning first-parent tarixi sanaladi.
- **Qatorlar** — haftaning diff'i, avtomatik fayllarsiz: lock fayllar, snapshot'lar, `dist/`, `*.gen.*`. Ular alohida ko'rsatiladi.
- **Mualliflar** — PR muallifining GitHub login'i bo'yicha. PR'siz push qilingan commit shu ismli PR muallifiga qo'shiladi. Bot'lar jamoa rasmiga chiqmaydi, lekin ularning ishi jami raqamlarda bor.
- **Reliz badge** — oxirgi GitHub release. `--prod <branch>` berilsa, badge prod branch va o'qilgan branch tree'larini solishtiradi. Tree'lar teng bo'lsa, hammasi reliz bo'lgan. Bu squash merge'dan keyin ham to'g'ri ishlaydi.
- **Tokenlar** — `~/.claude/projects/**/*.jsonl` fayllaridan. Sessiya papkasi repo'ning asosiy checkout'i ichida yoki `aiPaths`da bo'lsa, u shu repo'niki. Har javob bir marta sanaladi. Cloud sessiyalar (claude.ai/code) diskda yo'q, ular sanalmaydi.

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
--from, --to <YYYY-MM-DD>   hafta oralig'i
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

Hammasi sizning mashinangizda ishlaydi. Recap git'ni, `gh` orqali GitHub API'ni va lokal Claude Code transcript'larini o'qiydi. Transcript'lardan faqat jami raqamlar olinadi. `claude -p` ishlasa, haftadagi PR va issue sarlavhalari mavzu qatorlarini yozish uchun Claude'ga yuboriladi. Buni o'chirish uchun `--no-llm`.

## Litsenziya

[MIT](LICENSE)

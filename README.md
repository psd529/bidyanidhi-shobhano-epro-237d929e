# বিদ্যানিধি ERP

**শ্রীশ্রী গুরু-গৌরাঙ্গ জয়তঃ**

**বিদ্যানিধি ঋণদান ও সমবায় সমিতি** — এর জন্য সম্পূর্ণ বাংলা ভাষায় নির্মিত আধুনিক ERP সফটওয়্যার। সদস্য, ঋণ, সঞ্চয়, ভাউচার, লভ্যাংশ, বিমা ও রিপোর্ট — সব কিছু এক প্ল্যাটফর্মে।

---

## ✨ বৈশিষ্ট্য

- **১২টি সমন্বিত মডিউল** — সদস্য, শেয়ার মূলধন, ঋণ, কিস্তি, সঞ্চয়, ভাউচার, হিসাব খাত, লভ্যাংশ, বিমা, অডিট লগ, ইউজার ও রোল
- **অটো ক্যালকুলেশন** — ঋণে ১২% লাভ, বিমা প্রিমিয়াম (কাস্টমাইজেবল %), কিস্তি বিভাজন (Principal vs Profit)
- **সঞ্চয় সিস্টেম** — Deposit, Withdrawal, DPS, FDR, লভ্যাংশ বণ্টন
- **ভাউচার ও লেজার** — ডেবিট/ক্রেডিট এন্ট্রি, Chart of Accounts
- **ক্লোজিং সিস্টেম** — দৈনিক, মাসিক, বার্ষিক (Carry Forward অটো)
- **রিপোর্ট** — Trial Balance, Cashbook, Member Ledger, Income-Expense (PDF এক্সপোর্ট)
- **অফলাইন-ফার্স্ট** — নেট না থাকলেও IndexedDB-তে কাজ চলবে, নেট এলে অটো সিঙ্ক
- **রিয়েলটাইম সিঙ্ক** — এক ডিভাইসে পরিবর্তন করলে অন্য ডিভাইসে সাথে সাথে দেখাবে
- **রোল-ভিত্তিক নিরাপত্তা** — Admin, Manager, Cashier, Viewer
- **নোটিফিকেশন** — বেল আইকন, unread count, রিয়েলটাইম অ্যালার্ট
- **কাস্টমাইজেবল ড্যাশবোর্ড** — Drag-and-drop উইজেট
- **ডার্ক মোড + সম্পূর্ণ বাংলা UI** — বাংলা সংখ্যা (০-৯) সহ

---

## 🛠️ প্রযুক্তি

- **Frontend**: React 19, TanStack Start (SSR), Tailwind CSS v4
- **Backend**: Lovable Cloud (PostgreSQL + Auth + Realtime)
- **Fonts**: Hind Siliguri, Noto Serif Bengali
- **Deployment**: Cloudflare Pages / Lovable / Vercel

---

## 🚀 লোকাল ইনস্টলেশন

আপনার কম্পিউটারে চালাতে চাইলে:

```bash
# 1) রিপোজিটরি ক্লোন করুন
git clone https://github.com/<your-username>/bidyanidhi-connect.git
cd bidyanidhi-connect

# 2) প্যাকেজ ইনস্টল করুন (Bun লাগবে)
bun install

# 3) .env ফাইল তৈরি করুন (Lovable Cloud থেকে key কপি করুন)
cp .env.example .env

# 4) ডেভ সার্ভার চালু করুন
bun dev
```

ব্রাউজারে `http://localhost:5173` খুলুন।

---

## ☁️ Cloudflare Pages-এ ডিপ্লয় (Lovable ছাড়া চালাতে)

1. এই রিপোকে GitHub-এ push করুন
2. [Cloudflare Pages](https://pages.cloudflare.com/) এ যান → **Create Project** → GitHub রিপো সিলেক্ট করুন
3. Build settings:
   - **Build command**: `bun run build`
   - **Build output directory**: `.output/public`
   - **Node version**: `20` বা `22`
4. Environment variables (Settings → Environment variables):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
5. **Save & Deploy** — কয়েক মিনিটের মধ্যে লাইভ URL পাবেন

---

## 📂 প্রজেক্ট স্ট্রাকচার

```
src/
├── routes/           # পেজসমূহ (TanStack file-based routing)
├── components/       # UI কম্পোনেন্ট
├── lib/              # ইউটিলিটি (বাংলা সংখ্যা, ফরম্যাটিং)
├── integrations/     # Supabase auto-generated
└── styles.css        # গ্লোবাল ডিজাইন সিস্টেম
```

---

## 📜 লাইসেন্স

**MIT License** — আজীবন ফ্রি, ওপেন সোর্স।

Copyright © 2026 বিদ্যানিধি ঋণদান ও সমবায় সমিতি

এই সফটওয়্যার এবং সংশ্লিষ্ট ডকুমেন্টেশনের কপি যে কেউ বিনামূল্যে ব্যবহার, কপি, পরিবর্তন, মার্জ, প্রকাশ, বিতরণ, সাব-লাইসেন্স এবং/অথবা বিক্রি করার অনুমতি প্রাপ্ত। উপরের কপিরাইট নোটিশ এবং এই অনুমতি নোটিশ সফটওয়্যারের সব কপি বা উল্লেখযোগ্য অংশে অন্তর্ভুক্ত থাকতে হবে।

সফটওয়্যারটি "যেমন আছে" ভিত্তিতে সরবরাহ করা হয়, কোনো ধরনের ওয়ারেন্টি ছাড়াই।

---

## 🙏 কৃতজ্ঞতা

- **শ্রীশ্রী গুরু-গৌরাঙ্গ** — সকল কার্যের মূল প্রেরণা
- সমিতির সকল সদস্য ও পরিচালকমণ্ডলী

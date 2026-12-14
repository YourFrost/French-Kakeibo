import * as S from './store.js';
import { TYPES, TYPE_KEYS, FIXED_CATS, FIXED_PRESETS, BUDGET_IDEAS, fmtMonth, eur, iso, parseISO, parseAmount, uid, addDays, summary, insights, allocation, goalMonthly, monthsLeft, monthLabel, monthIndexFor, buildMonth, closureState, closurePending, splitSavings } from './calc.js';
import { ring, stackBar, bars, line, legend, yearBars, compareLines, kick, fill } from './charts.js';
import { openSheet, esc, toast } from './ui.js';

const view = document.getElementById('view');
const nav = document.getElementById('nav');
const now = () => new Date();
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const sum = (arr, f) => arr.reduce((t, x) => t + f(x), 0);
const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

const ui = { bmode: 'month', year: 0, tab: 'home', step: 0, filter: 'all', fbudget: 'all', q: '', mi: 0, lastId: null };
const lastMi = () => S.get().months.length - 1;
const later = fn => setTimeout(fn, 430);   // enchaîne une fenêtre une fois la précédente refermée

/* ---------- Icônes ---------- */
const P = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  home: P('<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z"/>'),
  journal: P('<path d="M8 6h11M8 12h11M8 18h11"/><circle cx="4" cy="6" r=".8"/><circle cx="4" cy="12" r=".8"/><circle cx="4" cy="18" r=".8"/>'),
  bilan: P('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  goals: P('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>'),
  plus: P('<path d="M12 5v14M5 12h14"/>'),
  gear: P('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  left: P('<path d="m15 6-6 6 6 6"/>'),
  right: P('<path d="m9 6 6 6-6 6"/>'),
  income: P('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  fixed: P('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18"/>'),
  goal: P('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>'),
  budget: P('<circle cx="12" cy="12" r="9"/><path d="M12 3v9h9"/>'),
  search: P('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  calendar: P('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  bell: P('<path d="M6 17V11a6 6 0 1 1 12 0v6l1.5 2h-15z"/><path d="M10 21h4"/>'),
  check: P('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
};

/* ---------- « Modèles » : point de départ des mois à venir (ne modifient jamais un mois déjà commencé) ---------- */
const KINDS = {
  fixed: {
    list: 'fixed', name: 'Mensualité',
    fields: it => [
      { name: 'label', label: 'Intitulé', value: it?.label, placeholder: 'Loyer' },
      { name: 'amount', label: 'Montant mensuel', type: 'money', value: it?.amount },
      { name: 'cat', label: 'Catégorie', type: 'choice', value: it?.cat || 'indispensable', options: Object.entries(FIXED_CATS).map(([value, c]) => ({ value, label: c.label, color: c.color })) },
      { name: 'day', label: 'Jour de prélèvement', type: 'day', optional: true, value: it?.day, placeholder: 'ex. 5', half: true },
      { name: 'until', label: 'Dernier mois', type: 'month', optional: true, value: it?.until, half: true, help: 'Pour une charge temporaire : elle s’arrête après ce mois.' },
    ],
    presets: FIXED_PRESETS,
  },
  budget: {
    list: 'budgets', name: 'Budget mensuel',
    fields: it => [
      { name: 'label', label: 'Poste de dépense', value: it?.label, placeholder: 'Courses', suggestions: BUDGET_IDEAS },
      { name: 'amount', label: 'Budget par mois', type: 'money', value: it?.amount, help: 'Une limite que tu t’accordes. Tu seras prévenu en l’approchant.' },
    ],
  },
  goal: {
    list: 'goals', name: 'Objectif d’épargne',
    fields: it => [
      { name: 'label', label: 'De quoi s’agit-il ?', value: it?.label, placeholder: 'Vacances', suggestions: ['Vacances', 'Fonds d’urgence', 'Voyage', 'Projet', 'Achat plaisir'] },
      { name: 'target', label: 'Montant à atteindre', type: 'money', value: it?.target },
      { name: 'saved', label: 'Déjà épargné', type: 'money', optional: true, value: it?.saved },
      { name: 'deadline', label: 'Échéance', type: 'month', optional: true, value: it?.deadline, half: true },
      { name: 'monthly', label: 'Ou versement / mois', type: 'money', optional: true, value: it?.monthly, half: true, help: 'Sans échéance, indique combien tu veux verser chaque mois.' },
    ],
  },
};

function openItem(kind, id) {
  const k = KINDS[kind];
  const arr = S.get()[k.list];
  const it = id ? arr.find(x => x.id === id) : null;
  openSheet({
    title: id ? `Modifier` : `Ajouter · ${k.name}`,
    message: kind !== 'goal' ? 'Ce modèle sert de point de départ aux prochains mois. Il ne change pas le mois en cours.' : '',
    fields: k.fields(it),
    presets: !it && k.presets ? k.presets : null,
    onSubmit: v => {
      if (kind === 'goal') v.saved = v.saved || 0;
      S.update(st => {
        if (it) Object.assign(st[k.list].find(x => x.id === id), v);
        else { const n = { id: S.uid(), ...v }; ui.lastId = n.id; st[k.list].push(n); }
      });
      render({ soft: true });
    },
    onDelete: it ? () => { S.update(st => { st[k.list] = st[k.list].filter(x => x.id !== id); }); render({ soft: true }); } : null,
  });
}

function openExpense(id) {
  const st = S.get();
  const e = id ? st.expenses.find(x => x.id === id) : null;
  const mo = st.months[e ? monthIndexFor(st, e.date) : lastMi()] || { budgets: [] };
  const labels = [...new Set(st.expenses.slice(-60).map(x => x.label).filter(Boolean))];
  openSheet({
    title: e ? 'Modifier la dépense' : 'Nouvelle dépense',
    noEnter: true,
    fields: [
      { name: 'amount', type: 'money', keypad: true, value: e?.amount },
      ...(mo.budgets.length ? [{ name: 'budget', label: 'Budget', type: 'choice', optional: true, value: e?.budget || '', options: mo.budgets.map(b => ({ value: b.id, label: b.label })) }] : []),
      { name: 'label', label: 'Note', optional: true, value: e?.label, placeholder: 'Courses, café, essence…', half: true, list: labels },
      { name: 'date', label: 'Date', type: 'date', value: e?.date || iso(now()), half: true },
    ],
    submitters: TYPE_KEYS.map(t => ({ value: t, label: TYPES[t].label, hint: TYPES[t].hint, cls: 'type' + (e?.type === t ? ' current' : ''), color: TYPES[t].color })),
    onSubmit: (v, type) => {
      const data = { amount: v.amount, label: v.label, date: v.date || iso(now()), type, cat: undefined, budget: v.budget || undefined };
      S.update(s => {
        if (e) Object.assign(s.expenses.find(x => x.id === id), data);
        else { const n = { id: S.uid(), ...data }; ui.lastId = n.id; s.expenses.push(n); }
      });
      const mi = monthIndexFor(S.get(), data.date);
      ui.mi = mi;
      render({ soft: true });
      let msg = `${eur(data.amount)} · ${TYPES[type].label} ajouté`;
      if (data.budget) {
        const b = summary(S.get(), mi, now()).budgets.find(x => x.id === data.budget);
        if (b && b.spent > b.amount) msg = `⚠️ Budget « ${b.label} » dépassé de ${eur(b.spent - b.amount)}`;
        else if (b && b.spent >= b.amount * 0.8) msg = `Budget « ${b.label} » à ${Math.round(b.spent / b.amount * 100)} %`;
      }
      toast(msg);
    },
    onDelete: e ? () => { S.update(s => { s.expenses = s.expenses.filter(x => x.id !== id); }); render({ soft: true }); toast('Dépense supprimée'); } : null,
  });
}

function openContribute(id) {
  const g = S.get().goals.find(x => x.id === id);
  openSheet({
    title: `Verser sur « ${esc(g.label)} »`,
    message: `Déjà ${eur(g.saved || 0)} sur ${eur(g.target)}.`,
    fields: [{ name: 'amount', type: 'money', keypad: true }],
    submitLabel: 'Ajouter à l’épargne',
    onSubmit: v => {
      S.update(st => { st.goals.find(x => x.id === id).saved = (g.saved || 0) + v.amount; });
      render({ soft: true });
      toast(g.saved + v.amount >= g.target ? 'Objectif atteint ! 🎉' : `${eur(v.amount)} mis de côté`);
    },
  });
}

/* ---------- Salaire (démarre un mois), autres rentrées, ajustements du mois ---------- */
/** « Salaire reçu » : saisi à la main, il TERMINE le mois en cours et en démarre un nouveau. */
function openSalary() {
  const st = S.get(), cur = st.months[lastMi()];
  openSheet({
    title: 'Salaire reçu',
    message: `Ton salaire termine le mois commencé le <b>${fmtD(parseISO(cur.start))}</b> et en démarre un nouveau.`,
    fields: [
      { name: 'amount', type: 'money', keypad: true, value: st.salary.amount || '' },
      { name: 'date', label: 'Reçu le', type: 'date', value: iso(now()) },
    ],
    submitLabel: 'Démarrer le nouveau mois',
    onSubmit: v => {
      if (v.date <= cur.start) { toast(`La date doit être après le ${fmtD(parseISO(cur.start))}`); return false; }
      S.update(d => { d.months.push(buildMonth(d, v.date, v.amount)); d.salary.amount = v.amount; });
      ui.mi = lastMi(); ui.year = monthLabel(S.get().months[ui.mi]).y; ui.tab = 'validate';
      later(() => render());
    },
  });
}

/** Salaire habituel (pré-rempli à chaque mois) ; à l'installation, il indique aussi le début du 1er mois. */
function openSalaryModel(ob) {
  const st = S.get();
  openSheet({
    title: ob ? 'Ton salaire' : 'Salaire habituel',
    message: ob ? 'Le montant net que tu reçois chaque mois, et la date de ton dernier versement : ton mois commence ce jour-là.' : 'Pré-rempli à chaque nouveau mois. Tu pourras le corriger à chaque fois.',
    fields: [
      { name: 'amount', type: 'money', keypad: true, value: st.salary.amount || '' },
      ...(ob ? [{ name: 'date', label: 'Dernier salaire reçu le', type: 'date', value: st.salary.since || iso(now()) }] : []),
    ],
    onSubmit: v => { S.update(d => { d.salary.amount = v.amount; if (ob) d.salary.since = v.date; }); render({ soft: true }); },
  });
}

/** Corrige le salaire réellement reçu ce mois-ci (ne change ni le modèle ni les autres mois). */
function openMonthSalary() {
  const mo = S.get().months[lastMi()];
  openSheet({
    title: 'Salaire de ce mois', message: 'Corrige le montant réellement reçu. Ne change que ce mois.',
    fields: [{ name: 'amount', type: 'money', keypad: true, value: mo.salary.amount }], submitLabel: 'Enregistrer',
    onSubmit: v => { S.update(d => { d.months[d.months.length - 1].salary.amount = v.amount; }); render({ soft: true }); },
  });
}

/** Autre rentrée d'argent (prime, remboursement, vente…) : s'ajoute au mois en cours, sans le terminer. */
function openExtra(id) {
  const st = S.get();
  const mo = id ? st.months.find(m => (m.extras || []).some(x => x.id === id)) : st.months[lastMi()];
  const x = id ? mo.extras.find(z => z.id === id) : null;
  openSheet({
    title: x ? 'Modifier la rentrée' : 'Autre rentrée d’argent',
    message: x ? '' : 'Prime, remboursement, vente… elle s’ajoute à l’argent disponible de ce mois.',
    fields: [
      { name: 'label', label: 'Intitulé', value: x?.label, placeholder: 'Prime', suggestions: ['Prime', 'Remboursement', 'Vente', 'Aide (CAF)', 'Cadeau reçu'] },
      { name: 'amount', type: 'money', keypad: true, value: x?.amount },
      { name: 'date', label: 'Date', type: 'date', value: x?.date || iso(now()) },
    ],
    submitLabel: x ? 'Enregistrer' : 'Ajouter la rentrée',
    onSubmit: v => {
      S.update(d => {
        const m = id ? d.months.find(z => z.id === mo.id) : d.months[d.months.length - 1];
        m.extras = m.extras || [];
        if (x) Object.assign(m.extras.find(z => z.id === id), v);
        else { const n = { id: uid(), ...v }; ui.lastId = n.id; m.extras.push(n); }
      });
      render({ soft: true });
      toast(`+${eur(v.amount)} ajoutés à ce mois`);
    },
    onDelete: x ? () => { S.update(d => { const m = d.months.find(z => z.id === mo.id); m.extras = m.extras.filter(z => z.id !== id); }); render({ soft: true }); } : null,
  });
}

/** Budget de CE mois : ne change pas le modèle ni les autres mois. */
function openMonthBudget(id) {
  const st = S.get(), mo = st.months[lastMi()], b = mo.budgets.find(x => x.id === id);
  openSheet({
    title: `Budget « ${esc(b.label)} »`,
    message: 'Cette modification ne concerne que le mois en cours.',
    fields: [{ name: 'amount', type: 'money', keypad: true, value: b.amount }],
    submitLabel: 'Enregistrer',
    deleteLabel: 'Retirer ce budget de ce mois',
    onSubmit: v => { S.update(d => { d.months[d.months.length - 1].budgets.find(x => x.id === id).amount = v.amount; }); render({ soft: true }); },
    onDelete: () => { S.update(d => { const m = d.months[d.months.length - 1]; m.budgets = m.budgets.filter(x => x.id !== id); }); render({ soft: true }); },
  });
}
/** Nouveau budget : ajouté au mois en cours ET au modèle (mois suivants). */
function addMonthBudget() {
  openSheet({
    title: 'Nouveau budget', message: 'Ajouté à ce mois et aux prochains.',
    fields: KINDS.budget.fields(null),
    onSubmit: v => {
      const b = { id: uid(), label: v.label, amount: v.amount };
      S.update(d => { d.budgets.push({ ...b }); d.months[d.months.length - 1].budgets.push({ ...b }); });
      render({ soft: true });
    },
  });
}
/** Charge ponctuelle : uniquement pour ce mois. */
function openOneOff() {
  openSheet({
    title: 'Charge ponctuelle', message: 'Uniquement pour ce mois : elle ne sera pas reprise le mois suivant.',
    fields: [
      { name: 'label', label: 'Intitulé', placeholder: 'Réparation, cadeau…' },
      { name: 'amount', label: 'Montant', type: 'money' },
      { name: 'cat', label: 'Catégorie', type: 'choice', value: 'temporaire', options: Object.entries(FIXED_CATS).map(([value, c]) => ({ value, label: c.label, color: c.color })) },
      { name: 'day', label: 'Jour de prélèvement', type: 'day', optional: true, placeholder: 'ex. 12' },
    ],
    onSubmit: v => { S.update(d => { d.months[d.months.length - 1].charges.push({ id: uid(), label: v.label, amount: v.amount, cat: v.cat, day: v.day, until: '', oneoff: true }); }); render({ soft: true }); },
  });
}

/* ---------- Helpers de vue ---------- */
const monthTitle = s => cap(new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(s.y, s.m, 1)));
const sumView = () => { ui.mi = Math.max(0, Math.min(lastMi(), ui.mi)); return summary(S.get(), ui.mi, now()); };
const mLong = (y, m) => new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(new Date(y, m, 1));
const fmtD = d => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(d);
const fmtDate = s => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(parseISO(s));
function dayLabel(s) {
  const t = iso(now()), y = iso(new Date(Date.now() - 864e5));
  if (s === t) return 'Aujourd’hui';
  if (s === y) return 'Hier';
  return cap(new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseISO(s)));
}
const dueLabel = n => n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : `Dans ${n} j`;

function itemRow(kind, it) {
  let sub, amt = it.amount;
  if (kind === 'goal') {
    amt = it.target;
    const m = goalMonthly(it, now());
    sub = it.deadline
      ? `D’ici ${cap(new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' }).format(parseISO(it.deadline + '-01')))} · ${eur(m)}/mois`
      : it.monthly ? `${eur(it.monthly)}/mois` : 'Sans échéance';
  } else if (kind === 'budget') sub = 'Par mois';
  else {
    sub = it.day ? `Le ${it.day} de chaque mois` : 'Chaque mois';
    if (kind === 'fixed') {
      const c = FIXED_CATS[it.cat || 'indispensable'];
      sub = `<i class="cdot" style="background:${fill(c.color)}"></i>${c.label} · ${sub}${it.until ? ` · jusqu’à ${fmtMonth(it.until)}` : ''}`;
    }
  }
  return `<button class="row${ui.lastId === it.id ? ' pop' : ''}" data-act="edit-item" data-kind="${kind}" data-id="${it.id}">
    <span class="ico ${kind}">${ICON[kind]}</span><span class="grow"><b>${esc(it.label)}</b><small>${sub}</small></span><span class="amt">${eur(amt)}</span></button>`;
}
function listBlock(kind, title, items, empty, hint) {
  return `<section class="card"><div class="card-h"><h3>${title}</h3><button class="link" data-act="add-item" data-kind="${kind}">+ Ajouter</button></div>
    ${hint ? `<p class="cap2">${hint}</p>` : ''}
    ${items.length ? `<div class="rows">${items.map(i => itemRow(kind, i)).join('')}</div>` : `<p class="empty-s">${empty}</p>`}</section>`;
}
function budgetsCard(s, add) {
  const head = `<div class="card-h"><h3>Mes budgets</h3>${add ? '<button class="link" data-act="add-mbudget">+ Ajouter</button>' : ''}</div>${add && s.budgets.length ? '<p class="cap2">Ta limite par poste. Ce que tu y dépenses est déjà compté dans « Dépensé ».</p>' : ''}`;
  if (!s.budgets.length) return add ? `<section class="card">${head}<p class="empty-s">Fixe-toi une limite par poste (courses, transport…) pour ne pas la dépasser.</p></section>` : '';
  return `<section class="card">${head}${s.budgets.map(b => {
    const r = b.spent / b.amount, cls = r > 1 ? 'over' : r >= 0.8 ? 'warn' : '';
    const inner = `<div class="bud-h"><b>${esc(b.label)}</b><span>${eur(b.spent)} <small>/ ${eur(b.amount)}</small></span></div>
      <div class="pbar"><i data-p="${Math.min(100, r * 100).toFixed(1)}%"></i></div>
      <small class="st">${r > 1 ? `▲ Dépassé de ${eur(b.spent - b.amount)}` : r >= 0.8 ? `! Bientôt atteint · il reste ${eur(b.amount - b.spent)}` : `Il reste ${eur(b.amount - b.spent)}`}</small>`;
    return add ? `<button class="bud ${cls}" data-act="edit-mbudget" data-id="${b.id}">${inner}</button>` : `<div class="bud ${cls}">${inner}</div>`;
  }).join('')}</section>`;
}
function fixedCatsCard(s) {
  if (!s.fixed) return '';
  const ks = Object.keys(FIXED_CATS);
  return `<section class="card"><div class="card-h"><h3>Mensualités par catégorie</h3></div>
    ${stackBar(ks.map(k => ({ v: s.fixedByCat[k], color: FIXED_CATS[k].color })))}
    <ul class="legend flat">${ks.map(k => `<li><i style="background:${fill(FIXED_CATS[k].color)}"></i><span>${FIXED_CATS[k].label}</span><b>${eur(s.fixedByCat[k])}</b></li>`).join('')}</ul></section>`;
}
function plaisirCard(s) {
  const pc = Object.entries(s.plaisirByCat).map(([label, v]) => ({ label, v })).filter(c => c.v > 0).sort((a, b) => b.v - a.v);
  if (!pc.length) return '';
  return `<section class="card"><div class="card-h"><h3>Tes plaisirs par budget</h3><small>${eur(s.byType.plaisir)}</small></div>
    ${pc.map((c, i) => `<div class="crow"><div class="crow-h"><span>${esc(c.label)}${i === 0 && pc.length > 1 ? ' <em class="rank">N°1</em>' : ''}</span><b>${eur(c.v)}</b><small>${Math.round(c.v / s.byType.plaisir * 100)} %</small></div>
      <div class="pbar plais"><i data-p="${(c.v / pc[0].v * 100).toFixed(1)}%"></i></div></div>`).join('')}
    ${s.budgets.length ? '' : '<p class="help hint">Crée des budgets et rattache-les à tes dépenses pour voir où partent tes plaisirs.</p>'}</section>`;
}

/* ---------- Sauvegarde, rappel ---------- */
/** Enregistre un fichier : feuille de partage du téléphone (Fichiers, Drive…) si possible, sinon téléchargement. */
async function saveFile(name, text, mime) {
  const file = new File([text], name, { type: mime });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return 'shared'; }
  } catch (e) { if (e.name === 'AbortError') return 'cancel'; }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}
const daysSince = s => Math.floor((now() - parseISO(s)) / 864e5);
function backupDue(st) {
  if (!st.onboarded || st.expenses.length < 10) return false;
  if (st.backupSnooze && st.backupSnooze > iso(now())) return false;
  return !st.lastBackup || daysSince(st.lastBackup) > 30;
}
function reminderDue(st = S.get()) {
  const r = st.reminder;
  if (!st.onboarded || !r || !r.on) return false;
  const t = now(), [h, mi] = r.time.split(':').map(Number), td = iso(t);
  if (t.getHours() * 60 + t.getMinutes() < h * 60 + mi) return false;
  return r.skip !== td && !st.expenses.some(e => e.date === td);
}

/* ---------- Fin de mois, mensualités du mois, rentrées ---------- */
/** Mois terminé le plus récent dont la fin n'est pas encore traitée (épargne à verser / reste à affecter). */
function closureInfo(st) {
  for (let i = st.months.length - 2; i >= 0; i--) {
    const c = closurePending(st, i, now());
    if (c) return { i, c };
  }
  return null;
}
function closureCard(s) {
  const st = S.get(), mo = s.mo, cl = mo.closure;
  const goalName = id => (st.goals.find(g => g.id === id) || { label: 'cagnotte supprimée' }).label;
  const lines = cl ? cl.allocations.map(a => `<div class="row static"><span class="grow"><b>${a.to === 'carry' ? 'Reporté au mois suivant' : a.to === 'plan' ? 'Épargne versée sur tes objectifs' : `Cagnotte · ${esc(goalName(a.to))}`}</b></span><span class="amt">${eur(a.amount)}</span></div>`).join('') : '';
  const pend = s.isPast ? closurePending(st, s.mi, now()) : null;
  if (!lines && !pend) return '';
  return `<section class="card"><div class="card-h"><h3>Fin de mois</h3></div>${lines ? `<div class="rows">${lines}</div>` : ''}
    ${pend ? `<p class="empty-s">${pend.tLeft >= 1 ? `${eur(pend.tLeft)} d’épargne à verser. ` : ''}${pend.lLeft >= 1 ? `${eur(pend.lLeft)} non dépensés. ` : ''}<button class="link" data-act="closure" data-id="${mo.id}">Traiter</button></p>` : ''}</section>`;
}
/** Traite la fin d'un mois terminé : verse l'épargne (réduite si le budget est dépassé) et affecte le reste non dépensé. */
function openClosure(id) {
  const st = S.get(), mi = st.months.findIndex(m => m.id === id);
  const c = closureState(st, mi, now());
  const goals = st.goals.filter(g => (g.saved || 0) < g.target);
  const canSave = c.tLeft >= 1 && goals.length > 0, canLeft = c.lLeft >= 1;
  if (!canSave && !canLeft) { S.update(d => { (d.months[mi].closure ||= { done: false, allocations: [] }).done = true; }); render({ soft: true }); return; }
  const info = [
    canSave ? (c.s.remaining >= 0 ? `Budget tenu 🎉 Ton épargne prévue (<b>${eur(c.tLeft)}</b>) peut être versée sur tes objectifs.` : `Budget dépassé de ${eur(-c.s.remaining)} : ton épargne est réduite à <b>${eur(c.tLeft)}</b>.`) : '',
    canLeft ? `Il reste <b>${eur(c.lLeft)}</b> non dépensés.` : '',
  ].filter(Boolean).join(' ');
  openSheet({
    title: `Fin de ${mLong(c.s.y, c.s.m)}`,
    message: info,
    fields: [
      ...(canSave ? [{ name: 'save', label: `Verser l’épargne (${eur(c.tLeft)}) sur tes objectifs ?`, type: 'choice', value: 'yes', options: [{ value: 'yes', label: 'Oui, verser' }, { value: 'no', label: 'Non' }] }] : []),
      ...(canLeft ? [
        { name: 'amount', type: 'money', keypad: true, value: round2(c.lLeft) },
        { name: 'dest', label: 'Que faire du reste non dépensé ?', type: 'choice', value: 'carry', options: [{ value: 'carry', label: 'Reporter au mois suivant' }, ...goals.map(g => ({ value: g.id, label: `Cagnotte · ${g.label}` })), { value: 'none', label: 'Rien, le garder de côté' }] },
      ] : []),
    ],
    submitLabel: 'Terminer ce mois', deleteLabel: 'Ne rien affecter',
    onSubmit: v => {
      const msgs = [];
      S.update(d => {
        const cl = (d.months[mi].closure ||= { done: false, allocations: [] });
        if (canSave && v.save === 'yes') {
          const split = splitSavings(d, mi, c.tLeft, now());
          split.forEach(x => { const g = d.goals.find(z => z.id === x.id); g.saved = (g.saved || 0) + x.amount; });
          const tot = sum(split, x => x.amount);
          if (tot > 0) { cl.allocations.push({ to: 'plan', amount: tot, split }); msgs.push(`${eur(tot)} d’épargne versés`); }
        }
        if (canLeft && v.dest !== 'none') {
          const amt = Math.min(v.amount, c.lLeft);
          if (v.dest === 'carry') { cl.allocations.push({ to: 'carry', amount: amt }); msgs.push(`${eur(amt)} reportés`); }
          else { const g = d.goals.find(z => z.id === v.dest); if (g) { g.saved = (g.saved || 0) + amt; cl.allocations.push({ to: v.dest, amount: amt }); msgs.push(`${eur(amt)} en cagnotte`); } }
        }
        cl.done = true;
      });
      render({ soft: true });
      toast(msgs.length ? msgs.join(' · ') : 'Mois terminé');
    },
    onDelete: () => { S.update(d => { (d.months[mi].closure ||= { done: false, allocations: [] }).done = true; }); render({ soft: true }); },
  });
}
/** Mensualités du mois : déjà déduites ; les dates ne servent qu'à savoir ce qui est passé / à venir. */
function debitsCard(s) {
  const head = `<div class="card-h"><h3>Mensualités du mois</h3><button class="link" data-act="open-validate">Modifier</button></div>`;
  if (!s.charges.length) return `<section class="card">${head}<p class="empty-s">Aucune mensualité ce mois-ci.</p></section>`;
  const up = s.debits.filter(d => !d.done), passed = s.debits.filter(d => d.done);
  const total = s.debited + s.toDebit;
  return `<section class="card">${head}
    <p class="cap2"><b>${eur(s.fixed)}</b> déjà déduits de ton disponible.</p>
    ${total ? `<div class="pbar deb"><i data-p="${(s.debited / total * 100).toFixed(1)}%"></i></div><p class="deb-sum"><span>${eur(s.debited)} prélevés</span><span>${eur(s.toDebit)} à venir</span></p>` : ''}
    ${up.length ? `<div class="rows">${up.slice(0, 5).map(d => `<div class="row static"><span class="ico fixed">${ICON.fixed}</span><span class="grow"><b>${esc(d.label)}</b><small>${dueLabel(d.inDays)} · ${fmtD(d.date)}</small></span><span class="amt">−${eur(d.amount)}</span></div>`).join('')}</div>` : ''}
    ${passed.length ? `<p class="fsum">✓ ${passed.length} mensualité${passed.length > 1 ? 's' : ''} déjà passée${passed.length > 1 ? 's' : ''} · ${eur(s.debited)}</p>` : ''}
    ${s.noDate.length ? `<p class="fsum">+ ${s.noDate.length} sans date · ${eur(s.noDateTotal)}</p>` : ''}</section>`;
}
/** Rentrées du mois : le salaire qui l'a démarré + les autres rentrées. */
function incomesCard(s) {
  return `<section class="card"><div class="card-h"><h3>Rentrées du mois</h3><button class="link" data-act="add-extra">+ Autre rentrée</button></div>
    <div class="rows"><button class="row" data-act="edit-month-salary"><span class="ico income">${ICON.income}</span><span class="grow"><b>${esc(s.mo.salary.label || 'Salaire')}</b><small>Reçu le ${fmtD(s.start)}</small></span><span class="amt plus">+${eur(s.salary)}</span></button>
    ${s.extras.map(x => `<button class="row${ui.lastId === x.id ? ' pop' : ''}" data-act="edit-extra" data-id="${x.id}"><span class="ico income">${ICON.income}</span><span class="grow"><b>${esc(x.label)}</b><small>${fmtD(parseISO(x.date))}</small></span><span class="amt plus">+${eur(x.amount)}</span></button>`).join('')}</div>
    <button class="btn soft" data-act="salary">Salaire reçu ? Commencer un nouveau mois</button></section>`;
}
function banners(st) {
  const s = summary(st, lastMi(), now());
  const b = [];
  if (s.pending) b.push(`<section class="card banner accent"><div><b>Nouveau mois : valide tes mensualités</b><small>${s.charges.length} mensualité${s.charges.length > 1 ? 's' : ''} et ton épargne à vérifier.</small></div><div class="bn-act"><button class="mini" data-act="open-validate">Valider</button></div></section>`);
  const cl = closureInfo(st);
  if (cl) {
    const sm = cl.c.s, parts = [cl.c.tLeft >= 1 ? `${eur(cl.c.tLeft)} d’épargne à verser` : '', cl.c.lLeft >= 1 ? `${eur(cl.c.lLeft)} non dépensés` : ''].filter(Boolean).join(' · ');
    b.push(`<section class="card banner accent"><div><b>Fin de ${mLong(sm.y, sm.m)} à traiter</b><small>${parts}</small></div><div class="bn-act"><button class="mini" data-act="closure" data-id="${sm.id}">Traiter</button></div></section>`);
  }
  if (s.overdue) b.push(`<section class="card banner accent"><div><b>Ton salaire est-il arrivé ?</b><small>Ton mois devait se terminer le ${fmtD(s.end)}.</small></div><div class="bn-act"><button class="mini" data-act="salary">Salaire reçu</button></div></section>`);
  if (reminderDue(st)) b.push(`<section class="card banner"><div><b>Tes dépenses du jour ?</b><small>Rien de noté aujourd’hui.</small></div><div class="bn-act"><button class="mini" data-act="add-expense">Ajouter</button><button class="link" data-act="skip-today">Rien aujourd’hui</button></div></section>`);
  if (backupDue(st)) b.push(`<section class="card banner"><div><b>Pense à sauvegarder tes données</b><small>${st.lastBackup ? `Dernière sauvegarde il y a ${daysSince(st.lastBackup)} jours.` : 'Aucune sauvegarde pour l’instant.'}</small></div><div class="bn-act"><button class="mini" data-act="export">Sauvegarder</button><button class="link" data-act="backup-later">Plus tard</button></div></section>`);
  return b.slice(0, 1).join('');   // une seule bannière à la fois : l'accueil reste lisible
}

function notes(list) {
  return `<div class="notes">${list.map(n => `<div class="note ${n.tone}"><i class="ni">${{ good: '✓', warn: '!', info: 'i' }[n.tone]}</i><p>${n.text}</p></div>`).join('')}</div>`;
}
const ALLOC_ROWS = al => [['var(--c-fix)', 'Mensualités', al.F], ['var(--c-sav)', 'Épargne', al.S], ['var(--c-bud)', 'Budgets', al.B], ['var(--c-free)', 'Reste libre', al.R]];
/** Barre + légende des 4 parts du revenu (Bilan, récapitulatif). */
function allocBar(s) {
  const rows = ALLOC_ROWS(allocation(s));
  return `${stackBar(rows.map(r => ({ v: r[2], color: r[0] })))}<ul class="legend flat">${rows.map(([c, l, v]) => `<li><i style="background:${fill(c)}"></i><span>${l}</span><b>${eur(v)}</b></li>`).join('')}</ul>`;
}
const monthNav = () => {
  const s = sumView();
  const range = s.isCurrent ? `depuis le ${fmtD(s.start)}` : `${fmtD(s.start)} – ${fmtD(s.end)}`;
  return `<div class="monthnav"><button data-act="month" data-d="-1" aria-label="Mois précédent" ${ui.mi <= 0 ? 'disabled' : ''}>${ICON.left}</button>
    <div class="mn"><b>${monthTitle(s)}</b><small>${range}</small></div>
    <button data-act="month" data-d="1" aria-label="Mois suivant" ${ui.mi >= lastMi() ? 'disabled' : ''}>${ICON.right}</button></div>`;
};

/* ---------- Installation ---------- */
function onboarding() {
  const st = S.get();
  const dots = `<div class="dots">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i === ui.step ? 'on' : i < ui.step ? 'done' : ''}"></i>`).join('')}</div>`;
  const back = ui.step > 0 ? `<button class="back" data-act="ob-back" aria-label="Retour">${ICON.left}</button>` : '<span></span>';
  const head = `<div class="ob-top">${back}${dots}<span></span></div>`;
  const next = (label, disabled) => `<div class="ob-foot"><button class="btn primary" data-act="ob-next" ${disabled ? 'disabled' : ''}>${label}</button></div>`;
  let body;
  if (ui.step === 0) {
    return `<div class="page ob welcome stagger">
      <div class="hero-logo">${ring([{ v: .42, color: 'var(--besoin)' }, { v: .33, color: 'var(--plaisir)' }, { v: .17, color: 'var(--imprevu)' }], { size: 150, stroke: 16 })}</div>
      <h1>Kakeibo</h1>
      <p class="lead">L’art japonais de tenir ses comptes, simplement. Chaque euro dépensé est un <b>besoin</b>, un <b>plaisir</b> ou un <b>imprévu</b>.</p>
      <ul class="pitch"><li><i style="background:var(--besoin)"></i>Dis-nous d’où vient ton argent</li><li><i style="background:var(--plaisir)"></i>Où il part chaque mois</li><li><i style="background:var(--imprevu)"></i>Et ce que tu veux construire</li></ul>
      <div class="field name-field"><label for="name">Comment t’appelles-tu ?</label><input id="name" autocomplete="given-name" autocapitalize="words" maxlength="30" placeholder="Ton prénom" value="${esc(st.name)}"></div>
      <div class="ob-foot"><button class="btn primary" data-act="ob-next" ${st.name ? '' : 'disabled'}>Commencer</button><small>Tes données restent sur ton téléphone.</small></div></div>`;
  }
  if (ui.step === 1) body = `<h1>Ton salaire</h1><p class="lead">Le montant net reçu chaque mois. À chaque salaire, tu le saisis toi-même : c’est ce qui <b>démarre un nouveau mois</b>.</p>
    <section class="card"><div class="rows"><button class="row" data-act="edit-salary-ob"><span class="ico income">${ICON.income}</span><span class="grow"><b>${st.salary.amount ? eur(st.salary.amount) : 'Ajouter mon salaire'}</b><small>${st.salary.since ? `Dernier versement le ${fmtDate(st.salary.since)}` : 'Montant net mensuel'}</small></span><span class="link">${st.salary.amount ? 'Modifier' : 'Ajouter'}</span></button></div></section>${next('Continuer', !(st.salary.amount > 0))}`;
  if (ui.step === 2) body = `<h1>Tes mensualités</h1><p class="lead">Loyer, abonnements, assurances… Elles seront listées au début de chaque mois pour que tu les valides.</p>${listBlock('fixed', 'Mensualités habituelles', st.fixed, 'Rien pour l’instant — tu peux passer cette étape.')}${next(st.fixed.length ? 'Continuer' : 'Passer')}`;
  if (ui.step === 3) body = `<h1>Tes budgets</h1><p class="lead">Une limite mensuelle par poste (courses, transport…) pour ne pas la dépasser. Optionnel.</p>${listBlock('budget', 'Budgets mensuels', st.budgets, 'Tu pourras en ajouter plus tard.')}${next(st.budgets.length ? 'Continuer' : 'Passer')}`;
  if (ui.step === 4) body = `<h1>Tes objectifs</h1><p class="lead">Qu’est-ce que tu veux t’offrir plus tard ? Avec ou sans délai. Chaque mois, la somme prévue est mise de côté.</p>${listBlock('goal', 'Objectifs d’épargne', st.goals, 'Vacances, fonds d’urgence, projet… ajoute-en un.')}${next(st.goals.length ? 'Voir mon budget' : 'Voir mon budget sans objectif')}`;
  if (ui.step === 5) {
    const tmp = { ...st, months: [{ ...buildMonth(st, st.salary.since || iso(now()), st.salary.amount), validated: true }] };
    const s = summary(tmp, 0, now());
    body = `<h1>Ton budget</h1><p class="lead">Voici ce qui reste à dépenser ce mois, une fois tes mensualités et ton épargne mises de côté.</p>
      <section class="card hero-sum"><small>À dépenser ce mois</small><div class="big ${s.budget < 0 ? 'neg' : ''}" data-count="${s.budget}">${eur(0)}</div>
      <p class="sub">soit environ <b>${eur(Math.max(0, s.budget) / s.dim)}</b> par jour</p>
      ${allocBar(s)}</section>
      <section class="card"><div class="card-h"><h3>Notes</h3></div>${notes(insights(tmp, s).slice(0, 4))}</section>
      <div class="ob-foot"><button class="btn primary" data-act="ob-finish">Lancer mon Kakeibo</button></div>`;
  }
  return `<div class="page ob stagger">${head}${body}</div>`;
}

/* ---------- Nouveau mois : validation des mensualités ---------- */
function vSummary() {
  const st = S.get(), s = summary(st, lastMi(), now());
  return `<div class="vsum" id="vsum">
    <div class="vl"><span>Salaire</span><b>${eur(s.salary)}</b></div>
    ${s.extrasTotal > 0 ? `<div class="vl"><span>Autres rentrées</span><b>+ ${eur(s.extrasTotal)}</b></div>` : ''}
    ${s.carryIn > 0 ? `<div class="vl"><span>Report du mois dernier</span><b>+ ${eur(s.carryIn)}</b></div>` : ''}
    <div class="vl"><span>Mensualités</span><b>− ${eur(s.fixed)}</b></div>
    <div class="vl"><span>Épargne du mois</span><b>− ${eur(s.savings)}</b></div>
    <div class="vl total ${s.budget < 0 ? 'neg' : ''}"><span>À dépenser ce mois</span><b>${eur(s.budget)}</b></div>
  </div>`;
}
function validatePage() {
  const st = S.get(), mo = st.months[lastMi()], s = summary(st, lastMi(), now());
  const amountIn = (kind, x) => `<div class="vamt"><input class="vin" inputmode="decimal" autocomplete="off" data-kind="${kind}" data-id="${x.id}" value="${esc(Number.isInteger(x.amount) ? String(x.amount) : x.amount.toFixed(2).replace('.', ','))}" aria-label="Montant de ${esc(x.label)}"><span>€</span></div>`;
  const row = (kind, x, meta) => `<div class="vrow${x.off ? ' off' : ''}">
    <button class="chk" data-act="v-toggle" data-kind="${kind}" data-id="${x.id}" aria-pressed="${!x.off}" aria-label="${x.off ? 'Inclure' : 'Exclure'} ${esc(x.label)}">${x.off ? '' : ICON.check}</button>
    <div class="vt"><b>${esc(x.label)}</b><small>${meta}</small></div>${amountIn(kind, x)}</div>`;
  const chargeMeta = c => `${FIXED_CATS[c.cat || 'indispensable'].label} · ${c.day ? `le ${c.day}` : 'sans date'}${c.until ? ` · jusqu’à ${fmtMonth(c.until)}` : ''}${c.oneoff ? ' · ponctuelle' : ''}`;
  return `<div class="page stagger">
    <header class="top"><button class="back" data-act="v-later" aria-label="Plus tard">${ICON.left}</button><h1>${mo.validated ? 'Mensualités du mois' : 'Nouveau mois'}</h1><span></span></header>
    <p class="lead tight">Mois commencé le <b>${fmtD(s.start)}</b> — vérifie tes mensualités : elles seront <b>déduites de ce mois uniquement</b>, sans changer les autres mois.</p>
    <section class="card"><div class="card-h"><h3>Mensualités</h3><button class="link" data-act="v-add">+ Charge ponctuelle</button></div>
      ${mo.charges.length ? mo.charges.map(c => row('charge', c, chargeMeta(c))).join('') : '<p class="empty-s">Aucune mensualité dans ton modèle.</p>'}
      <p class="help hint">Décoche une ligne pour l’ignorer ce mois-ci, ou corrige son montant.</p></section>
    ${(mo.savings || []).length ? `<section class="card"><div class="card-h"><h3>Épargne du mois</h3></div>
      ${mo.savings.map(x => row('saving', x, x.goalId ? 'Objectif' : 'Épargne')).join('')}
      <p class="help hint">Cet argent est mis de côté d’office. Il sera versé sur tes objectifs à la fin du mois si ton budget est tenu.</p></section>` : ''}
    <section class="card">${vSummary()}</section>
    <div class="ob-foot"><button class="btn primary" data-act="v-done">${mo.validated ? 'Terminer' : 'Valider et commencer le mois'}</button></div>
  </div>`;
}

/* ---------- Accueil ---------- */
/** Carte principale : « combien puis-je encore dépenser ? » — un chiffre, une barre, une phrase. */
function heroCard(s, al) {
  const over = s.remaining < 0;
  const nextAt = fmtD(addDays(s.end, 1));
  const how = `<p class="how">Disponible = salaire ${eur(s.salary)}${s.extrasTotal > 0 ? ` + autres rentrées ${eur(s.extrasTotal)}` : ''}${s.carryIn > 0 ? ` + report ${eur(s.carryIn)}` : ''} − mensualités ${eur(s.fixed)}${s.savings > 0 ? ` − épargne ${eur(s.savings)}` : ''}.</p>`;
  const prov = s.pending ? `<p class="prov">Provisoire : <button class="link" data-act="open-validate">valide tes mensualités</button> pour confirmer ce montant.</p>` : '';
  if (s.budget <= 0) {
    return `<section class="card hero2"><small class="cap">À dépenser</small><div class="big neg">${eur(s.remaining)}</div>
      <p class="sub">Tes mensualités (${eur(s.fixed)})${s.savings > 0 ? ` et ton épargne (${eur(s.savings)})` : ''} dépassent tes rentrées (${eur(s.income)}). Ajuste-les ou ajoute une rentrée.</p>${prov}${how}</section>`;
  }
  const bar = stackBar([...TYPE_KEYS.map(k => ({ v: s.byType[k], color: TYPES[k].color })), ...(over ? [] : [{ v: s.remaining, color: 'transparent' }])]);
  const perDay = !over && s.remaining > 0 && s.daysLeft
    ? `<p class="perday">Soit environ <b>${eur(s.perDay)}</b> par jour pendant ${s.daysLeft} jour${s.daysLeft > 1 ? 's' : ''}.</p>`
    : over ? '' : '<p class="perday">Plus rien de disponible : seulement l’essentiel !</p>';
  let sv = '';
  if (al.S > 0) {
    sv = over
      ? `<div class="note warn"><i class="ni">!</i><p>Ton épargne prévue (<b>${eur(al.S)}</b>) est entamée de <b>${eur(al.eroded)}</b> : elle ne sera versée qu’en partie à la fin du mois.</p></div>`
      : `<div class="note good"><i class="ni">✓</i><p><b>${eur(al.S)}</b> sont déjà mis de côté pour ton épargne. Ils seront versés sur tes objectifs à la fin du mois si tu restes dans ton budget.</p></div>`;
  }
  return `<section class="card hero2">
    <small class="cap">${over ? 'Budget dépassé' : `Il te reste à dépenser avant ton prochain salaire (vers le ${nextAt})`}</small>
    <div class="big ${over ? 'neg' : ''}" data-count="${Math.abs(s.remaining)}">${eur(0)}</div>
    ${over ? `<p class="sub">▲ Tu as dépensé ${eur(-s.remaining)} de plus que ce qui était disponible.</p>` : ''}
    ${bar}
    <div class="bar-l"><span>Dépensé <b>${eur(s.spent)}</b></span><span>Disponible <b>${eur(s.budget)}</b></span></div>
    ${perDay}${sv}${prov}${how}
  </section>`;
}

/** Où va le revenu : 4 parts, chacune expliquée en une phrase. */
function incomeCard(al) {
  if (!al.P) return '';
  const rows = [
    ['var(--c-fix)', 'Mensualités', al.F, 'Loyer, abonnements… déduits dès le début du mois'],
    ['var(--c-sav)', 'Épargne', al.S, 'Mise de côté d’office, versée en fin de mois si ton budget est tenu'],
    ['var(--c-bud)', 'Budgets', al.B, 'Tes limites par poste (courses, sorties…)'],
    ['var(--c-free)', 'Reste libre', al.R, 'Pour tout le reste'],
  ].filter(r => r[2] > 0);
  return `<section class="card"><div class="card-h"><h3>Où va ton revenu</h3><small>${eur(al.P)} ce mois-ci</small></div>
    ${stackBar(rows.map(r => ({ v: r[2], color: r[0] })))}
    <div class="inc">${rows.map(([c, l, v, e]) => `<div class="ir"><i style="background:${fill(c)}"></i><div class="it"><b>${l}</b><span>${e}</span></div><div class="ia"><b>${eur(v)}</b><small>${Math.round(v / al.P * 100)} %</small></div></div>`).join('')}</div></section>`;
}

function home() {
  const st = S.get(), t = now();
  const s = summary(st, lastMi(), t), al = allocation(s);
  const date = cap(new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(t));
  return `<div class="page stagger">
    <header class="top"><div><small>${date}</small><h1>Bonjour${st.name ? ' ' + esc(st.name) : ''} 👋</h1></div><button class="icon-btn" data-act="tab" data-v="settings" aria-label="Réglages">${ICON.gear}</button></header>
    ${banners(st)}
    ${heroCard(s, al)}
    <p class="sec">Dépensé ce mois-ci, par type</p>
    <section class="types">${TYPE_KEYS.map(k => `<div class="tcard"><i style="background:${fill(TYPES[k].color)}"></i><small>${TYPES[k].label}</small><b data-count="${s.byType[k]}">${eur(0)}</b></div>`).join('')}</section>
    ${budgetsCard(s, true)}
    ${incomesCard(s)}
    ${debitsCard(s)}
    ${incomeCard(al)}
    <section class="card"><div class="card-h"><h3>Notes du moment</h3></div>${notes(insights(st, s).slice(0, 2))}</section>
  </div>`;
}

/* ---------- Journal ---------- */
/** Lignes du journal : dépenses filtrées + mensualités déjà passées + rentrées. */
function journalRows(s) {
  const f = ui.filter, fb = ui.fbudget, q = ui.q.trim().toLowerCase();
  const bname = id => (s.budgets.find(b => b.id === id) || {}).label || '';
  const rows = [];
  s.items.forEach(e => {
    if (f !== 'all' && e.type !== f) return;
    if (fb === 'none' && e.budget) return;
    if (fb !== 'all' && fb !== 'none' && e.budget !== fb) return;
    if (q && !`${e.label || ''} ${bname(e.budget)} ${TYPES[e.type].label} ${String(e.amount).replace('.', ',')}`.toLowerCase().includes(q)) return;
    rows.push({ kind: 'exp', date: e.date, e, bname: bname(e.budget) });
  });
  if ((f === 'all' || f === 'debit') && fb === 'all') {
    s.debits.filter(d => d.done && (!q || d.label.toLowerCase().includes(q) || 'mensualité prélèvement'.includes(q))).forEach(d => rows.push({ kind: 'deb', date: iso(d.date), d }));
  }
  if ((f === 'all' || f === 'income') && fb === 'all') {
    const incs = [{ id: null, label: s.mo.salary.label || 'Salaire', amount: s.salary, date: s.mo.start, extra: false }, ...s.extras.map(x => ({ ...x, extra: true }))];
    incs.filter(x => !q || x.label.toLowerCase().includes(q) || 'rentrée salaire'.includes(q)).forEach(x => rows.push({ kind: 'inc', date: x.date, x }));
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}
function journalList() {
  const s = sumView(), rows = journalRows(s);
  const exp = rows.filter(r => r.kind === 'exp');
  const filtered = ui.q || ui.filter !== 'all' || ui.fbudget !== 'all';
  const line = filtered ? `<p class="fsum"><b>${exp.length}</b> dépense${exp.length > 1 ? 's' : ''} · <b>${eur(sum(exp, r => r.e.amount))}</b></p>` : '';
  if (!rows.length) return `${line}<div class="empty"><div class="bubble">${ICON.journal}</div><p>${filtered ? 'Aucun résultat.' : 'Aucune dépense ce mois-ci.'}</p><small>${filtered ? 'Essaie un autre filtre.' : 'Appuie sur + pour noter la première.'}</small></div>`;
  const groups = {};
  rows.forEach(r => (groups[r.date] ||= []).push(r));
  const rowHTML = r => {
    if (r.kind === 'exp') return `<button class="row${ui.lastId === r.e.id ? ' pop' : ''}" data-act="edit-expense" data-id="${r.e.id}"><span class="dot" style="background:${fill(TYPES[r.e.type].color)}"></span><span class="grow"><b>${esc(r.e.label || TYPES[r.e.type].label)}</b><small>${TYPES[r.e.type].label}${r.bname ? ' · ' + esc(r.bname) : ''}</small></span><span class="amt">−${eur(r.e.amount)}</span></button>`;
    if (r.kind === 'inc') {
      const tag = r.x.extra ? 'button' : 'div';
      return `<${tag} class="row${r.x.extra ? '' : ' static'}" ${r.x.extra ? `data-act="edit-extra" data-id="${r.x.id}"` : ''}><span class="ico income">${ICON.income}</span><span class="grow"><b>${esc(r.x.label)}</b><small>${r.x.extra ? 'Autre rentrée' : 'Salaire'}</small></span><span class="amt plus">+${eur(r.x.amount)}</span></${tag}>`;
    }
    return `<div class="row static debit"><span class="ico fixed">${ICON.fixed}</span><span class="grow"><b>${esc(r.d.label)}</b><small>Mensualité</small></span><span class="amt">−${eur(r.d.amount)}</span></div>`;
  };
  return line + Object.entries(groups).map(([d, list]) => `<section class="day"><h4><span>${dayLabel(d)}</span><span>${eur(sum(list.filter(r => r.kind === 'exp'), r => r.e.amount))}</span></h4><div class="rows card">${list.map(rowHTML).join('')}</div></section>`).join('');
}
function journal() {
  const s = sumView(), f = ui.filter;
  const chip = (act, v, label, on, color) => `<button class="chip${on ? ' on' : ''}" data-act="${act}" data-v="${v}">${color ? `<i class="cdot" style="background:${fill(color)}"></i>` : ''}${esc(label)}</button>`;
  const types = [chip('filter', 'all', 'Tout', f === 'all'), ...TYPE_KEYS.map(k => chip('filter', k, TYPES[k].label, f === k, TYPES[k].color)), chip('filter', 'debit', 'Mensualités', f === 'debit'), chip('filter', 'income', 'Rentrées', f === 'income')].join('');
  const active = ui.q || f !== 'all' || ui.fbudget !== 'all';
  const buds = s.budgets.length ? `<div class="chips sub">${[chip('fbudget', 'all', 'Tous budgets', ui.fbudget === 'all'), ...s.budgets.map(b => chip('fbudget', b.id, b.label, ui.fbudget === b.id)), chip('fbudget', 'none', 'Sans budget', ui.fbudget === 'none')].join('')}</div>` : '';
  return `<div class="page stagger">
    <header class="top"><h1>Journal</h1><button class="link" data-act="csv">Exporter CSV</button></header>${monthNav()}
    <section class="card total"><small>Dépensé ce mois</small><div class="big" data-count="${s.spent}">${eur(0)}</div>
      ${stackBar(TYPE_KEYS.map(k => ({ v: s.byType[k], color: TYPES[k].color })))}</section>
    <div class="search">${ICON.search}<input id="q" type="search" placeholder="Rechercher (note, budget, montant…)" value="${esc(ui.q)}" autocomplete="off"></div>
    <div class="chips">${types}</div>${buds}
    ${active ? '<button class="link reset" data-act="reset-filters">✕ Réinitialiser les filtres</button>' : ''}
    <div id="jlist">${journalList()}</div>
  </div>`;
}

/* ---------- Bilan ---------- */
function bilanMonth() {
  const st = S.get(), s = sumView();
  const tot = s.spent;
  const qs = [
    ['Combien ai-je d’argent ?', eur(s.income)],
    ['Combien je veux en épargner ?', eur(s.savings)],
    ['Combien ai-je dépensé ?', eur(s.spent + s.fixed)],
  ];
  const top = TYPE_KEYS.slice().sort((a, b) => s.byType[b] - s.byType[a])[0];
  const advice = !tot ? 'Note tes dépenses au fil de l’eau pour voir apparaître tes habitudes.'
    : s.remaining < 0 ? `Tu as dépassé ton budget de ${eur(-s.remaining)}. Le poste le plus lourd : ${TYPES[top].label.toLowerCase()} (${eur(s.byType[top])}). Fixe-toi un plafond pour le mois prochain.`
    : `Ton poste principal : ${TYPES[top].label.toLowerCase()} (${eur(s.byType[top])}). ${top === 'plaisir' ? 'Choisis les plaisirs qui comptent vraiment.' : top === 'imprevu' ? 'Alimente un fonds d’urgence pour amortir les surprises.' : 'Cherche si un besoin peut être optimisé.'}`;
  return `${monthNav()}
    ${closureCard(s)}
    <section class="card"><div class="card-h"><h3>Répartition de ton revenu</h3></div>
      ${allocBar(s)}</section>
    ${fixedCatsCard(s)}
    ${budgetsCard(s, false)}
    <section class="card"><div class="card-h"><h3>Où part ton argent</h3></div>
      ${tot ? `<div class="donut-row">${ring(TYPE_KEYS.map(k => ({ v: s.byType[k] / tot, color: TYPES[k].color })), { size: 150, stroke: 18, children: `<small>Total</small><b class="mid" data-count="${tot}">${eur(0)}</b>` })}${legend(s.byType, tot)}</div>` : '<p class="empty-s">Pas encore de dépenses ce mois-ci.</p>'}</section>
    ${plaisirCard(s)}
    ${tot && s.budget > 0 ? `<section class="card"><div class="card-h"><h3>Rythme du mois</h3><span class="key"><i class="k1"></i>Réel <i class="k2"></i>Idéal</span></div>${line(s.cumulative, s.budget, Math.max(1, s.day))}</section>` : ''}
    ${tot ? `<section class="card"><div class="card-h"><h3>Jour par jour</h3></div>${bars(s.daily)}</section>` : ''}
    <section class="card"><div class="card-h"><h3>Notes</h3></div>${notes(insights(st, s).slice(0, 5))}</section>
    <section class="card kk"><div class="card-h"><h3>Les 4 questions du Kakeibo</h3></div>
      ${qs.map(([q, a]) => `<div class="q"><span>${q}</span><b>${a}</b></div>`).join('')}
      <div class="q last"><span>Comment puis-je m’améliorer ?</span><p>${advice}</p></div></section>`;
}

/* ---------- Bilan : modes Comparer & Année ---------- */
const mShort = (y, m) => new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(new Date(y, m, 1)).replace('.', '');
const deltaHTML = (a, b) => {
  const d = a - b;
  if (Math.abs(d) < 0.005) return '<span class="delta flat">=</span>';
  const p = b ? ` (${d > 0 ? '+' : '−'}${Math.round(Math.abs(d) / b * 100)} %)` : '';
  return `<span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲ +' : '▼ −'}${eur(Math.abs(d))}${p}</span>`;
};
/** Dépenses d'un mois jusqu'au jour `limit` inclus (comparaison à périmètre égal). */
function upTo(s, limit) {
  const dayOf = e => Math.round((parseISO(e.date) - s.start) / 864e5) + 1;
  const byType = { besoin: 0, plaisir: 0, imprevu: 0 }, byBudget = {};
  s.items.forEach(e => {
    if (dayOf(e) > limit) return;
    byType[e.type] += e.amount;
    if (e.budget) byBudget[e.budget] = (byBudget[e.budget] || 0) + e.amount;
  });
  return { byType, byBudget, total: sum(TYPE_KEYS, k => byType[k]) };
}

function bilanCompare() {
  const st = S.get(), cur = sumView();
  if (ui.mi <= 0) return `${monthNav()}<div class="empty"><div class="bubble">${ICON.bilan}</div><p>Pas de mois précédent.</p><small>La comparaison apparaît dès le deuxième mois.</small></div>`;
  const prev = summary(st, ui.mi - 1, now());
  const limit = cur.isCurrent ? cur.day : cur.dim;
  const A = upTo(cur, limit), B = upTo(prev, limit);
  const cn = cap(mShort(cur.y, cur.m)), pn = cap(mShort(prev.y, prev.m));
  if (!A.total && !B.total) return `${monthNav()}<div class="empty"><div class="bubble">${ICON.bilan}</div><p>Rien à comparer pour l’instant.</p><small>Il faut des dépenses sur ${cap(mLong(cur.y, cur.m))} ou ${mLong(prev.y, prev.m)}.</small></div>`;

  const maxT = Math.max(...TYPE_KEYS.flatMap(k => [A.byType[k], B.byType[k]]), 1);
  const w = v => `${(v / maxT * 100).toFixed(1)}%`;
  const types = TYPE_KEYS.map(k => `<div class="cmp"><div class="cmp-h"><span><i class="cdot" style="background:${fill(TYPES[k].color)}"></i>${TYPES[k].label}</span>${deltaHTML(A.byType[k], B.byType[k])}</div>
    <div class="cmp-b"><small>${cn}</small><div class="pbar"><i style="background:${fill(TYPES[k].color)}" data-p="${w(A.byType[k])}"></i></div><b>${eur(A.byType[k])}</b></div>
    <div class="cmp-b prev"><small>${pn}</small><div class="pbar"><i style="background:${fill(TYPES[k].color)};opacity:.38" data-p="${w(B.byType[k])}"></i></div><b>${eur(B.byType[k])}</b></div></div>`).join('');

  const names = new Map([...cur.budgets, ...prev.budgets].map(b => [b.id, b.label]));
  const bl = [...names].map(([id, label]) => ({ label, a: A.byBudget[id] || 0, p: B.byBudget[id] || 0 })).filter(x => x.a || x.p);
  const budgetsRows = bl.length ? `<section class="card"><div class="card-h"><h3>Par budget</h3></div><div class="rows">${bl.map(x =>
    `<div class="row static"><span class="grow"><b>${esc(x.label)}</b><small>${pn} : ${eur(x.p)}</small></span><span class="mcol"><span class="amt">${eur(x.a)}</span>${deltaHTML(x.a, x.p)}</span></div>`).join('')}</div></section>` : '';

  const curve = cur.cumulative.slice(0, Math.max(1, limit));
  const notesList = [];
  const dTot = A.total - B.total;
  if (B.total === 0) notesList.push({ tone: 'info', text: `Pas de dépenses enregistrées en ${mLong(prev.y, prev.m)} : rien à comparer pour l’instant.` });
  else {
    notesList.push({ tone: dTot > B.total * 0.1 ? 'warn' : dTot < 0 ? 'good' : 'info', text: `Tu dépenses ${eur(Math.abs(dTot))} ${dTot > 0 ? 'de plus' : 'de moins'} qu’en ${mLong(prev.y, prev.m)}${cur.isCurrent ? ' au même point du mois' : ''}.` });
    const big = TYPE_KEYS.map(k => ({ k, d: A.byType[k] - B.byType[k] })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
    if (Math.abs(big.d) > 0.5) notesList.push({ tone: big.d > 0 ? 'warn' : 'good', text: `Le poste qui a le plus bougé : ${TYPES[big.k].label.toLowerCase()} (${big.d > 0 ? '+' : '−'}${eur(Math.abs(big.d))}).` });
  }
  return `${monthNav()}
    <section class="card cmp-total"><small>Dépensé en ${mLong(cur.y, cur.m)}${cur.isCurrent ? ` (jours 1 à ${limit})` : ''}</small>
      <div class="big" data-count="${A.total}">${eur(0)}</div>
      <p class="vs">${B.total ? `${deltaHTML(A.total, B.total)} <span>vs ${mLong(prev.y, prev.m)} : ${eur(B.total)}</span>` : `<span>Pas de données en ${mLong(prev.y, prev.m)}</span>`}</p></section>
    <section class="card"><div class="card-h"><h3>Par type</h3></div>${types}</section>
    ${budgetsRows}
    <section class="card"><div class="card-h"><h3>Cumul des dépenses</h3><span class="key"><i class="k1"></i>${cn} <i class="k2"></i>${pn}</span></div>${compareLines(curve, prev.cumulative)}</section>
    <section class="card"><div class="card-h"><h3>Notes</h3></div>${notes(notesList)}</section>`;
}

/** Les 12 mois d'une année (un mois est rattaché à l'année de son milieu) ; { none: true } si absent. */
function yearData(y) {
  const st = S.get(), t = now();
  const all = st.months.map((mo, i) => ({ i, ...monthLabel(mo) })).filter(l => l.y === y).map(l => summary(st, l.i, t));
  const slots = Array.from({ length: 12 }, (_, m) => {
    const hit = all.filter(s => s.m === m);
    if (!hit.length) return { none: true, y, m, spent: 0, byType: { besoin: 0, plaisir: 0, imprevu: 0 }, budget: 0, remaining: 0, isCurrent: false };
    if (hit.length === 1) return hit[0];
    // deux périodes portant le même nom : on additionne les dépenses pour le graphique
    return { ...hit[hit.length - 1], spent: sum(hit, s => s.spent), byType: Object.fromEntries(TYPE_KEYS.map(k => [k, sum(hit, s => s.byType[k])])) };
  });
  slots.all = all;
  return slots;
}
function bilanYear() {
  const st = S.get(), y = ui.year;
  const labels = st.months.map(monthLabel);
  const minY = Math.min(...labels.map(l => l.y)), maxY = Math.max(...labels.map(l => l.y));
  const months = yearData(y), real = months.all;
  const withData = real.filter(s => s.spent > 0);
  const total = sum(real, s => s.spent);
  const yearNav = `<div class="monthnav"><button data-act="year" data-d="-1" aria-label="Année précédente" ${y <= minY ? 'disabled' : ''}>${ICON.left}</button><b>${y}</b>
    <button data-act="year" data-d="1" aria-label="Année suivante" ${y >= maxY ? 'disabled' : ''}>${ICON.right}</button></div>`;
  if (!total) return `${yearNav}<div class="empty"><div class="bubble">${ICON.bilan}</div><p>Aucune dépense en ${y}.</p><small>Les mois se remplissent au fil de tes saisies.</small></div>`;

  const last = labels[labels.length - 1];
  const limit = y === last.y ? last.m : 11;
  const prevTotal = sum(yearData(y - 1).slice(0, limit + 1), s => s.spent);
  const done = withData.filter(s => !s.isCurrent);           // mois terminés (le mois en cours est partiel)
  const avg = done.length ? sum(done, s => s.spent) / done.length : total;
  const byType = Object.fromEntries(TYPE_KEYS.map(k => [k, sum(real, s => s.byType[k])]));
  const worst = done.slice().sort((a, b) => b.spent - a.spent)[0];
  const best = done.slice().sort((a, b) => a.spent - b.spent)[0];
  const over = done.filter(s => s.budget > 0 && s.remaining < 0).length;
  const maxM = Math.max(...months.map(s => s.spent), 1);
  const budget = (real[real.length - 1] || {}).budget || 0;

  const list = real.map(s => {
    const pv = months[s.m - 1], p = pv ? pv.spent : 0;
    return `<button class="row" data-act="goto-month" data-i="${s.mi}"><span class="grow"><b>${cap(mLong(y, s.m))}</b><div class="pbar thin"><i data-p="${(s.spent / maxM * 100).toFixed(1)}%"></i></div></span>
      <span class="mcol"><span class="amt">${s.spent ? eur(s.spent) : '—'}</span>${s.isCurrent ? '<small>en cours</small>' : s.spent && p ? deltaHTML(s.spent, p) : ''}</span></button>`;
  }).join('');

  const nl = [{ tone: 'info', text: `Tu as dépensé ${eur(total)} en ${y}${done.length ? `, soit ${eur(avg)} en moyenne sur les ${done.length} mois terminés` : ''}.` }];
  if (done.length > 1) {
    nl.push({ tone: 'warn', text: `Mois le plus dépensier : ${mLong(y, worst.m)} (${eur(worst.spent)}).` });
    nl.push({ tone: 'good', text: `Mois le plus sobre : ${mLong(y, best.m)} (${eur(best.spent)}).` });
  }
  if (budget > 0 && done.length) nl.push(over ? { tone: 'warn', text: `Tu as dépassé ton budget ${over} mois sur ${done.length}.` } : { tone: 'good', text: 'Budget respecté tous les mois. Bravo !' });
  if (prevTotal > 0) nl.push({ tone: total > prevTotal ? 'warn' : 'good', text: `${total > prevTotal ? 'Tu dépenses davantage' : 'Tu dépenses moins'} qu’en ${y - 1} sur la même période (${eur(Math.abs(total - prevTotal))} d’écart).` });

  return `${yearNav}
    <section class="card cmp-total"><small>Dépensé en ${y}</small><div class="big" data-count="${total}">${eur(0)}</div>
      <p class="vs"><span>${eur(avg)} / mois en moyenne${done.length ? ' (mois terminés)' : ''}</span></p>
      ${prevTotal > 0 ? `<p class="vs">${deltaHTML(total, prevTotal)} <span>vs ${y - 1} (même période)</span></p>` : ''}</section>
    <section class="card"><div class="card-h"><h3>Mois par mois</h3>${budget > 0 ? '<span class="key"><i class="k2"></i>Budget</span>' : ''}</div>
      ${yearBars(months.map(s => s.byType), budget)}</section>
    <section class="card"><div class="card-h"><h3>Répartition sur l’année</h3></div>${stackBar(TYPE_KEYS.map(k => ({ v: byType[k], color: TYPES[k].color })))}<div style="height:14px"></div>${legend(byType, total)}</section>
    <section class="card"><div class="card-h"><h3>Détail par mois</h3><small>Touche pour ouvrir</small></div><div class="rows">${list}</div></section>
    <section class="card"><div class="card-h"><h3>Notes</h3></div>${notes(nl)}</section>`;
}

function bilan() {
  const modes = [['month', 'Mois'], ['compare', 'Comparer'], ['year', 'Année']];
  const body = ui.bmode === 'compare' ? bilanCompare() : ui.bmode === 'year' ? bilanYear() : bilanMonth();
  return `<div class="page stagger"><header class="top"><h1>Bilan</h1></header>
    <div class="seg">${modes.map(([k, l]) => `<button class="${ui.bmode === k ? 'on' : ''}" data-act="bmode" data-v="${k}">${l}</button>`).join('')}</div>${body}</div>`;
}

/* ---------- Objectifs ---------- */
function goals() {
  const st = S.get(), t = now(), s = summary(st, lastMi(), t);
  const planned = id => sum(s.savingsItems.filter(x => x.goalId === id), x => x.amount);
  return `<div class="page stagger">
    <header class="top"><h1>Objectifs</h1><button class="icon-btn" data-act="add-item" data-kind="goal" aria-label="Ajouter">${ICON.plus}</button></header>
    ${st.goals.length ? `<p class="lead tight">Mis de côté ce mois-ci : <b>${eur(s.savings)}</b></p>` : ''}
    ${st.goals.map(g => {
      const p = Math.min(1, (g.saved || 0) / g.target), done = p >= 1, m = planned(g.id) || goalMonthly(g, t);
      return `<section class="card goal${done ? ' done' : ''}">
        <div class="goal-h"><div><h3>${esc(g.label)}</h3><small>${done ? 'Objectif atteint 🎉' : g.deadline ? `${monthsLeft(g.deadline, t)} mois restants · ${eur(m)}/mois` : g.monthly ? `${eur(m)}/mois · sans échéance` : 'Sans échéance'}</small></div><b class="pctn">${Math.round(p * 100)} %</b></div>
        <div class="pbar"><i data-p="${(p * 100).toFixed(1)}%"></i></div>
        <div class="goal-f"><span><b>${eur(g.saved || 0)}</b> / ${eur(g.target)}</span>
          <span><button class="link" data-act="edit-item" data-kind="goal" data-id="${g.id}">Modifier</button>${done ? '' : `<button class="mini" data-act="contribute" data-id="${g.id}">+ Verser</button>`}</span></div></section>`;
    }).join('') || `<div class="empty"><div class="bubble">${ICON.goals}</div><p>Aucun objectif pour l’instant.</p><button class="btn primary sm" data-act="add-item" data-kind="goal">Créer un objectif</button></div>`}
  </div>`;
}

/* ---------- Réglages ---------- */
function settings() {
  const st = S.get(), r = st.reminder || {}, mo = st.months[lastMi()];
  return `<div class="page stagger">
    <header class="top"><button class="back" data-act="tab" data-v="home" aria-label="Retour">${ICON.left}</button><h1>Réglages</h1><span></span></header>
    <section class="card"><div class="card-h"><h3>Profil</h3></div><div class="rows"><button class="row" data-act="edit-name"><span class="grow"><b>Prénom</b><small>${esc(st.name || 'Non renseigné')}</small></span><span class="link">Modifier</span></button></div></section>
    <section class="card"><div class="card-h"><h3>Mois en cours</h3></div><p class="cap2">Commencé le ${fmtDate(mo.start)} avec ton salaire.</p><div class="rows">
      <button class="row" data-act="salary"><span class="ico income">${ICON.income}</span><span class="grow"><b>Salaire reçu</b><small>Termine ce mois et en démarre un nouveau</small></span></button>
      <button class="row" data-act="add-extra"><span class="ico income">${ICON.plus}</span><span class="grow"><b>Ajouter une rentrée</b><small>Prime, remboursement… (sans terminer le mois)</small></span></button>
      <button class="row" data-act="open-validate"><span class="ico fixed">${ICON.fixed}</span><span class="grow"><b>Mensualités de ce mois</b><small>Vérifier ou modifier, pour ce mois uniquement</small></span></button></div></section>
    <p class="lead tight">Tes modèles : ils servent de point de départ à chaque nouveau mois. <b>Les modifier ne change pas les mois déjà commencés.</b></p>
    <section class="card"><div class="card-h"><h3>Salaire habituel</h3></div><div class="rows"><button class="row" data-act="edit-salary"><span class="ico income">${ICON.income}</span><span class="grow"><b>${eur(st.salary.amount || 0)}</b><small>Pré-rempli à chaque nouveau mois</small></span><span class="link">Modifier</span></button></div></section>
    ${listBlock('fixed', 'Mensualités habituelles', st.fixed, 'Aucune mensualité.')}
    ${listBlock('budget', 'Budgets habituels', st.budgets, 'Aucun budget.')}
    ${listBlock('goal', 'Objectifs et cagnottes', st.goals, 'Aucun objectif.')}
    <section class="card"><div class="card-h"><h3>Rappel quotidien</h3></div><div class="rows">
      <button class="row" data-act="edit-reminder"><span class="ico fixed">${ICON.bell}</span><span class="grow"><b>${r.on ? `Activé · ${r.time}` : 'Désactivé'}</b><small>Te rappelle de noter tes dépenses du jour</small></span><span class="link">Régler</span></button>
      ${r.on ? `<button class="row" data-act="reminder-ics"><span class="grow"><b>Ajouter à mon calendrier</b><small>Notification fiable chaque jour, même app fermée</small></span></button>` : ''}</div></section>
    <section class="card"><div class="card-h"><h3>Affichage</h3></div><div class="rows"><button class="row" data-act="toggle-patterns"><span class="grow"><b>Motifs sur les couleurs</b><small>Rayures, points, quadrillage : aide à distinguer les catégories (daltonisme)</small></span><span class="link">${st.patterns === false ? 'Désactivés' : 'Activés'}</span></button></div></section>
    <section class="card"><div class="card-h"><h3>Données</h3></div>
      <p class="store" id="persist">Vérification du stockage…</p>
      <div class="rows"><button class="row" data-act="export"><span class="grow"><b>Sauvegarder sur mon téléphone</b><small>${st.lastBackup ? `Dernière sauvegarde : ${cap(fmtDate(st.lastBackup))}` : 'Jamais sauvegardé'} · fichier à enregistrer dans Fichiers / Drive</small></span></button>
      <button class="row" data-act="import"><span class="grow"><b>Restaurer une sauvegarde</b><small>Remplace les données actuelles</small></span></button>
      <button class="row danger" data-act="reset"><span class="grow"><b>Tout effacer</b><small>Revenir à zéro</small></span></button></div>
      <input type="file" id="file" accept="application/json" hidden></section>
  </div>`;
}

/* ---------- Navigation & rendu ---------- */
const TABS = [['home', 'Accueil'], ['journal', 'Journal'], ['bilan', 'Bilan'], ['goals', 'Objectifs']];
function navHTML() {
  const b = ([k, l]) => `<button data-act="tab" data-v="${k}" class="${ui.tab === k ? 'on' : ''}" aria-label="${l}">${ICON[k === 'goals' ? 'goals' : k]}<span>${l}</span></button>`;
  return `${b(TABS[0])}${b(TABS[1])}<button class="fab" data-act="add-expense" aria-label="Ajouter une dépense">${ICON.plus}</button>${b(TABS[2])}${b(TABS[3])}`;
}
const VIEWS = { home, journal, bilan, goals, settings, validate: validatePage };

function render({ soft = false } = {}) {
  const st = S.get();
  document.documentElement.dataset.pat = st.patterns === false ? 'off' : 'on';
  const ready = st.onboarded && st.months.length > 0;
  const y = view.scrollTop, wy = window.scrollY;
  view.classList.toggle('soft', soft);
  if (!ready) {
    document.body.classList.add('onboarding');
    nav.innerHTML = '';
    view.innerHTML = onboarding();
  } else {
    ui.mi = Math.max(0, Math.min(lastMi(), ui.mi));
    document.body.classList.remove('onboarding');
    document.body.classList.toggle('focus', ui.tab === 'validate');
    view.innerHTML = VIEWS[ui.tab]();
    nav.innerHTML = navHTML();
  }
  view.querySelectorAll('.stagger > *').forEach((el, i) => el.style.setProperty('--i', i));
  if (soft) { window.scrollTo(0, wy); view.scrollTop = y; } else window.scrollTo(0, 0);
  kick(view);
  ui.lastId = null;
  if (ready && ui.tab === 'settings') S.isPersisted().then(p => {
    const el = document.getElementById('persist');
    if (el) el.innerHTML = p ? '🔒 Stockage protégé par ton navigateur.' : 'Stockage non garanti : installe l’app sur l’écran d’accueil et fais une sauvegarde régulière.';
  });
}

const ACTIONS = {
  tab: a => { ui.tab = a.dataset.v; if (ui.tab !== 'journal' && ui.tab !== 'bilan') ui.mi = lastMi(); render(); },
  'add-expense': () => openExpense(),
  'edit-expense': a => openExpense(a.dataset.id),
  'add-item': a => openItem(a.dataset.kind),
  'edit-item': a => openItem(a.dataset.kind, a.dataset.id),
  contribute: a => openContribute(a.dataset.id),
  salary: () => openSalary(),
  'add-extra': () => openExtra(),
  'edit-extra': a => openExtra(a.dataset.id),
  'add-mbudget': () => addMonthBudget(),
  'edit-mbudget': a => openMonthBudget(a.dataset.id),
  'edit-salary': () => openSalaryModel(false),
  'edit-month-salary': () => openMonthSalary(),
  'edit-salary-ob': () => openSalaryModel(true),
  month: a => { ui.mi = Math.max(0, Math.min(lastMi(), ui.mi + Number(a.dataset.d))); render(); },
  filter: a => { ui.filter = a.dataset.v; render({ soft: true }); },
  bmode: a => { ui.bmode = a.dataset.v; render(); },
  year: a => { ui.year += Number(a.dataset.d); render(); },
  'goto-month': a => { ui.mi = Number(a.dataset.i); ui.bmode = 'month'; render(); },
  'open-validate': () => { ui.tab = 'validate'; render(); },
  'v-later': () => { ui.tab = 'home'; render(); },
  'v-toggle': a => {
    S.update(d => { const mo = d.months[d.months.length - 1]; const x = (a.dataset.kind === 'saving' ? mo.savings : mo.charges).find(z => z.id === a.dataset.id); if (x) x.off = !x.off; });
    render({ soft: true });
  },
  'v-add': () => openOneOff(),
  'v-done': () => {
    S.update(d => { d.months[d.months.length - 1].validated = true; });
    ui.tab = 'home'; render();
    const cl = closureInfo(S.get());
    if (cl) later(() => openClosure(cl.c.s.id));      // fin du mois précédent : épargne à verser, reste à affecter
  },
  'edit-name': () => openSheet({
    title: 'Ton prénom', autofocus: true, fields: [{ name: 'firstname', label: 'Prénom', value: S.get().name, placeholder: 'Ton prénom' }],
    onSubmit: v => { S.update(st => { st.name = v.firstname; }); render({ soft: true }); },
  }),
  'ob-next': () => { ui.step++; render(); },
  'ob-back': () => { ui.step--; render(); },
  'ob-finish': () => {
    S.update(st => {
      const m = buildMonth(st, st.salary.since || iso(now()), st.salary.amount);
      m.validated = true;
      st.months = [m]; st.onboarded = true; delete st.salary.since;
    });
    ui.mi = 0; ui.year = monthLabel(S.get().months[0]).y; ui.tab = 'home'; render();
  },
  export: async () => {
    const r = await saveFile(`kakeibo-${iso(now())}.json`, S.exportJSON(), 'application/json');
    if (r === 'cancel') return;
    S.update(st => { st.lastBackup = iso(now()); });
    render({ soft: true });
    toast(r === 'shared' ? 'Sauvegarde envoyée' : 'Sauvegarde téléchargée');
  },
  'toggle-patterns': () => { S.update(st => { st.patterns = st.patterns === false; }); render({ soft: true }); },
  'backup-later': () => { S.update(st => { st.backupSnooze = iso(new Date(Date.now() + 7 * 864e5)); }); render({ soft: true }); },
  'reset-filters': () => { ui.q = ''; ui.filter = 'all'; ui.fbudget = 'all'; render({ soft: true }); },
  fbudget: a => { ui.fbudget = a.dataset.v; render({ soft: true }); },
  csv: async () => {
    const s = sumView();
    const bname = id => (s.budgets.find(b => b.id === id) || {}).label || '';
    const rows = [['Date', 'Type', 'Montant', 'Budget', 'Note'], ...s.items.slice().sort((a, b) => a.date.localeCompare(b.date)).map(e => [e.date, TYPES[e.type].label, String(e.amount).replace('.', ','), bname(e.budget), e.label || ''])];
    const text = '﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const r = await saveFile(`kakeibo-${s.key}.csv`, text, 'text/csv');
    if (r !== 'cancel') toast('Export du mois créé');
  },
  closure: a => openClosure(a.dataset.id),
  'skip-today': () => { S.update(st => { st.reminder.skip = iso(now()); }); render({ soft: true }); },
  'edit-reminder': () => {
    const r = S.get().reminder;
    openSheet({
      title: 'Rappel quotidien',
      message: 'Un bandeau t’invite à noter tes dépenses si tu n’as rien saisi aujourd’hui. Pour une vraie notification, même app fermée, ajoute ensuite le rappel à ton calendrier.',
      fields: [
        { name: 'on', label: 'Rappel', type: 'choice', value: r.on ? 'on' : 'off', options: [{ value: 'on', label: 'Activé' }, { value: 'off', label: 'Désactivé' }] },
        { name: 'time', label: 'Heure', type: 'time', value: r.time || '20:00' },
      ],
      onSubmit: v => { S.update(st => { st.reminder = { on: v.on === 'on', time: v.time, skip: '' }; }); render({ soft: true }); toast(v.on === 'on' ? `Rappel à ${v.time}` : 'Rappel désactivé'); },
    });
  },
  'reminder-ics': async () => {
    const r = S.get().reminder, t = now(), p = n => String(n).padStart(2, '0');
    const [h, m] = r.time.split(':');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kakeibo//FR', 'BEGIN:VEVENT', 'UID:kakeibo-rappel-quotidien@kakeibo',
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
      `DTSTART:${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}T${h}${m}00`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY',
      'SUMMARY:Noter mes dépenses du jour (Kakeibo)', 'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Kakeibo : note tes dépenses du jour', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const res = await saveFile('rappel-kakeibo.ics', ics, 'text/calendar');
    if (res !== 'cancel') toast('Ouvre le fichier pour l’ajouter au calendrier');
  },
  import: () => document.getElementById('file').click(),
  reset: () => openSheet({
    title: 'Tout effacer ?', message: 'Toutes tes données (mois, dépenses, objectifs) seront supprimées définitivement.',
    submitLabel: 'Oui, tout effacer', fields: [],
    submitters: [{ label: 'Oui, tout effacer', value: 'ok', cls: 'danger-fill' }],
    onSubmit: () => { S.reset(); ui.step = 0; ui.tab = 'home'; ui.mi = 0; render(); },
  }),
};

document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (a && ACTIONS[a.dataset.act] && !a.disabled) ACTIONS[a.dataset.act](a);
});
document.addEventListener('change', e => {
  if (e.target.id !== 'file') return;
  const f = e.target.files[0];
  if (!f) return;
  f.text().then(t => {
    try {
      const d = JSON.parse(t);
      if (!Array.isArray(d.expenses) || !(Array.isArray(d.incomes) || Array.isArray(d.months))) throw 0;
      S.replace({ ...d, onboarded: true });
      ui.mi = lastMi(); ui.year = monthLabel(S.get().months[ui.mi]).y;
      render(); toast('Sauvegarde importée');
    } catch { toast('Fichier invalide'); }
  });
});

document.addEventListener('input', e => {
  if (e.target.id === 'q') {
    ui.q = e.target.value;
    const l = document.getElementById('jlist');
    if (l) l.innerHTML = journalList();
    return;
  }
  if (e.target.classList.contains('vin')) {            // montant modifié sur la page de validation
    const { kind, id } = e.target.dataset;
    S.update(d => { const mo = d.months[d.months.length - 1]; const x = (kind === 'saving' ? mo.savings : mo.charges).find(z => z.id === id); if (x) x.amount = parseAmount(e.target.value); });
    const box = document.getElementById('vsum');
    if (box) box.outerHTML = vSummary();
    return;
  }
  if (e.target.id !== 'name') return;
  const v = e.target.value.trim();
  S.update(st => { st.name = v; });
  const b = document.querySelector('[data-act=ob-next]');
  if (b) b.disabled = !v;
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'name' && e.target.value.trim()) { e.preventDefault(); e.target.blur(); ACTIONS['ob-next'](); }
});

// Rappel quotidien : surveille l'heure et le changement de jour
let lastDue = false, lastDay = iso(now());
function tick() {
  if (!S.get().onboarded) return;
  const d = reminderDue(), today = iso(now());
  if (today !== lastDay) { lastDay = today; lastDue = d; if (ui.tab !== 'validate') render({ soft: true }); return; }
  if (d !== lastDue) { lastDue = d; if (ui.tab === 'home') render({ soft: true }); }
}
setInterval(tick, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

(async () => {
  const restored = await S.init();
  const st = S.get();
  if (st.months.length) { ui.mi = lastMi(); ui.year = monthLabel(st.months[ui.mi]).y; }
  lastDue = reminderDue();
  render();
  if (restored) toast('Données restaurées depuis la copie de secours');
})();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});

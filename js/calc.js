// Toute la logique de calcul du budget (sans accès DOM).
export const TYPES = {
  besoin:  { label: 'Besoin',  hint: 'Indispensable',   color: 'var(--besoin)' },
  plaisir: { label: 'Plaisir', hint: 'Envie, loisir',   color: 'var(--plaisir)' },
  imprevu: { label: 'Imprévu', hint: 'Urgence, surprise', color: 'var(--imprevu)' },
};
export const TYPE_KEYS = Object.keys(TYPES);

export const FIXED_CATS = {
  indispensable: { label: 'Indispensable', color: 'var(--besoin)' },
  loisirs:       { label: 'Loisirs',       color: 'var(--plaisir)' },
  temporaire:    { label: 'Temporaire',    color: 'var(--imprevu)' },
};
export const PLAISIR_CATS = [
  { key: 'sorties', label: 'Sorties & restos' }, { key: 'shopping', label: 'Shopping' },
  { key: 'culture', label: 'Culture & loisirs' }, { key: 'sport', label: 'Sport & bien-être' },
  { key: 'moto', label: 'Moto & auto' }, { key: 'tech', label: 'High-tech & jeux' },
  { key: 'voyage', label: 'Voyages' }, { key: 'cadeaux', label: 'Cadeaux' }, { key: 'autre', label: 'Autre' },
];
export const catLabel = k => (PLAISIR_CATS.find(c => c.key === k) || { label: 'Autre' }).label;

/** Catalogue de charges courantes : { label, cat } → pré-remplit le formulaire. */
const I = 'indispensable', L = 'loisirs', T = 'temporaire';
export const FIXED_PRESETS = [
  { name: 'Divertissement', items: [['Netflix', L], ['Spotify', L], ['Disney+', L], ['Prime Video', L], ['Canal+', L], ['YouTube Premium', L], ['Abonnement jeux vidéo', L], ['Presse / magazine', L]] },
  { name: 'Activité', items: [['Salle de sport', L], ['Club de sport', L], ['Cours (musique, danse…)', L], ['Piscine', L], ['Activité enfants', L]] },
  { name: 'Logement', items: [['Loyer', I], ['Électricité', I], ['Gaz', I], ['Eau', I], ['Box internet', I], ['Assurance habitation', I], ['Charges de copropriété', I]] },
  { name: 'Transport', items: [['Assurance moto', I], ['Assurance auto', I], ['Abonnement transports', I], ['Crédit auto / moto', T], ['Parking / garage', I]] },
  { name: 'Numérique', items: [['Forfait mobile', I], ['Stockage cloud', L], ['Logiciel / application', L], ['Box repas / coffret', L]] },
  { name: 'Santé', items: [['Mutuelle', I], ['Assurance prévoyance', I], ['Abonnement bien-être', L]] },
  { name: 'Finances', items: [['Crédit conso', T], ['Remboursement de dette', T], ['Frais bancaires', I], ['Impôts', I], ['Don / association', L]] },
  { name: 'Famille', items: [['Garde d’enfants', I], ['Cantine / école', I], ['Pension alimentaire', I], ['Argent de poche', L]] },
].map(g => ({ name: g.name, items: g.items.map(([label, cat]) => ({ label, cat })) }));
export const BUDGET_IDEAS = ['Courses', 'Transport', 'Carburant', 'Restaurants', 'Moto', 'Santé', 'Vêtements', 'Sorties', 'Cadeaux', 'Animaux'];

export const fmtMonth = ym => new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(parseISO(ym + '-01'));

const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const daysIn = (y, m) => new Date(y, m + 1, 0).getDate(); // m : 0-11
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const dayDiff = (a, b) => Math.round((b - a) / 864e5);
export const parseAmount = s => {
  const n = parseFloat(String(s ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

const nf0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const eur = n => {
  const r = round2(n) || 0;
  return Number.isInteger(r) ? nf0.format(r) : nf2.format(r);
};
export const pct = n => `${Math.round(n * 100)} %`;

/** Mois restants jusqu'à l'échéance (mois courant inclus, minimum 1). */
export function monthsLeft(deadline, now) {
  const [y, m] = deadline.split('-').map(Number);
  return Math.max(1, (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()) + 1);
}

/** Montant à mettre de côté chaque mois pour un objectif. */
export function goalMonthly(g, now) {
  const rest = Math.max(0, g.target - (g.saved || 0));
  if (!rest) return 0;
  return g.deadline ? rest / monthsLeft(g.deadline, now) : (g.monthly || 0);
}

const sum = (arr, f) => arr.reduce((t, x) => t + f(x), 0);

/* =====================================================================
   Mois : un mois COMMENCE à chaque salaire saisi (manuellement) et se termine
   la veille du salaire suivant. Chaque mois possède sa propre copie des
   mensualités, budgets et de l'épargne prévue : modifier le « modèle »
   (Réglages) n'a d'effet que sur les mois à venir.
   ===================================================================== */
export const periodKey = (y, m) => `${y}-${pad(m + 1)}`;
/** Mois de rattachement : celui où tombe le milieu de la période (début + 15 jours). */
export function monthLabel(mo) { const d = addDays(parseISO(mo.start), 15); return { y: d.getFullYear(), m: d.getMonth() }; }
export const monthKey = mo => { const l = monthLabel(mo); return periodKey(l.y, l.m); };
/** Index du mois contenant une date (les dates antérieures au 1er mois y sont rattachées). */
export function monthIndexFor(st, dateISO) {
  let idx = 0;
  st.months.forEach((m, i) => { if (m.start <= dateISO) idx = i; });
  return idx;
}

/** Date de prélèvement d'une charge (jour du mois) dans la période, ou null. */
function debitDate(day, start, end) {
  for (const base of [start, end]) {
    const d = new Date(base.getFullYear(), base.getMonth(), Math.min(day, daysIn(base.getFullYear(), base.getMonth())));
    if (d >= start && d <= end) return d;
  }
  return null;
}

/** Épargne prévue par objectif pour un mois qui commence à `startISO`. */
function planSavings(st, startISO) {
  const d = parseISO(startISO);
  return st.goals.filter(g => (g.saved || 0) < g.target)
    .map(g => ({ id: uid(), goalId: g.id, label: g.label, amount: round2(goalMonthly(g, d)) })).filter(x => x.amount > 0);
}

/** Nouveau mois préparé à partir du « modèle » (mensualités, budgets, objectifs). À valider par l'utilisateur. */
export function buildMonth(st, startISO, salaryAmount) {
  const key = monthKey({ start: startISO });
  return {
    id: uid(), start: startISO, validated: false, closure: null,
    salary: { label: (st.salary && st.salary.label) || 'Salaire', amount: salaryAmount },
    extras: [],
    charges: st.fixed.filter(f => !f.until || f.until >= key).map(f => ({ id: uid(), srcId: f.id, label: f.label, amount: f.amount, cat: f.cat || 'indispensable', day: f.day || null, until: f.until || '' })),
    budgets: (st.budgets || []).map(b => ({ id: b.id, label: b.label, amount: b.amount })),
    savings: planSavings(st, startISO),
  };
}

/** Synthèse d'un mois (index dans st.months). */
export function summary(st, mi, now = new Date()) {
  const mo = st.months[mi], nxt = st.months[mi + 1], prev = st.months[mi - 1];
  const start = parseISO(mo.start);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const isCurrent = !nxt;
  let end, endEstimated = false;
  if (nxt) end = addDays(parseISO(nxt.start), -1);
  else {   // mois en cours : fin estimée = veille du même jour le mois suivant
    const y = start.getFullYear(), m = start.getMonth() + 1;
    end = addDays(new Date(y, m, Math.min(start.getDate(), daysIn(y, m))), -1);
    endEstimated = true;
  }
  const key = monthKey(mo), { y, m } = monthLabel(mo);
  const items = st.expenses.filter(e => (mi === 0 || e.date >= mo.start) && (!nxt || e.date < nxt.start));

  const byType = Object.fromEntries(TYPE_KEYS.map(t => [t, sum(items.filter(e => e.type === t), e => e.amount)]));
  const charges = (mo.charges || []).filter(c => !c.off);
  const fixed = sum(charges, c => c.amount);
  const fixedByCat = Object.fromEntries(Object.keys(FIXED_CATS).map(c => [c, sum(charges.filter(f => (f.cat || 'indispensable') === c), f => f.amount)]));
  const savingsItems = (mo.savings || []).filter(x => !x.off);
  const savings = sum(savingsItems, x => x.amount);
  const salary = mo.salary.amount, extrasTotal = sum(mo.extras || [], x => x.amount), income = salary + extrasTotal;

  const budgetsList = mo.budgets || [];
  const plaisirByCat = {};
  // Plaisirs regroupés par budget choisi (ancienne catégorie conservée pour les anciennes saisies).
  const budgetName = id => budgetsList.find(b => b.id === id)?.label;
  items.forEach(e => {
    if (e.type !== 'plaisir') return;
    const c = budgetName(e.budget) || (e.cat ? catLabel(e.cat) : 'Sans budget');
    plaisirByCat[c] = (plaisirByCat[c] || 0) + e.amount;
  });
  const budgets = budgetsList.map(b => ({ ...b, spent: sum(items.filter(e => e.budget === b.id), e => e.amount) }));

  // Report du mois précédent (fin de mois)
  const carryIn = prev && prev.closure ? sum(prev.closure.allocations.filter(a => a.to === 'carry'), a => a.amount) : 0;

  // À dépenser = salaire + autres rentrées + report − mensualités − épargne prévue
  const budget = income + carryIn - fixed - savings;
  const spent = sum(TYPE_KEYS, t => byType[t]);
  const remaining = budget - spent;

  const dim = dayDiff(start, end) + 1;
  const rawDay = dayDiff(start, today) + 1;
  const overdue = isCurrent && today > end;                      // le salaire suivant se fait attendre
  const day = isCurrent ? Math.max(1, Math.min(rawDay, dim)) : dim;
  const daysLeft = isCurrent ? Math.min(dim, Math.max(1, dim - rawDay + 1)) : 0;
  const perDay = daysLeft && remaining > 0 ? remaining / daysLeft : 0;
  const expected = budget > 0 ? (budget * day) / dim : 0;

  const daily = Array.from({ length: dim }, () => ({ besoin: 0, plaisir: 0, imprevu: 0 }));
  items.forEach(e => { daily[Math.max(0, Math.min(dim - 1, dayDiff(start, parseISO(e.date))))][e.type] += e.amount; });
  let acc = 0;
  const cumulative = daily.map(d => (acc += d.besoin + d.plaisir + d.imprevu));

  // Mensualités datées (information : elles sont déjà déduites du mois)
  const debits = charges.filter(f => f.day).map(f => ({ kind: 'fixed', id: f.id, label: f.label, amount: f.amount, date: debitDate(f.day, start, end) }))
    .filter(d => d.date).map(d => ({ ...d, done: d.date <= today, inDays: Math.round((d.date - today) / 864e5) })).sort((a, b) => a.date - b.date);
  const debited = sum(debits.filter(d => d.done), d => d.amount);
  const toDebit = sum(debits.filter(d => !d.done), d => d.amount);
  const noDate = charges.filter(f => !f.day);

  return { mo, mi, id: mo.id, key, y, m, start, end, endEstimated, pending: !mo.validated, overdue, salary, extrasTotal, extras: mo.extras || [], charges, savingsItems,
    items, byType, fixedByCat, plaisirByCat, budgets, carryIn, income, fixed, savings, budget, spent, remaining, dim, day, daysLeft, perDay, expected,
    isCurrent, isPast: !isCurrent, daily, cumulative, debits, debited, toDebit, noDate, noDateTotal: sum(noDate, f => f.amount) };
}

/**
 * Répartition du revenu d'un mois : mensualités, épargne prévue, budgets, reste libre.
 * « eroded » : part de l'épargne prévue entamée quand on dépasse ce qui est à dépenser.
 */
export function allocation(s) {
  const P = s.income + s.carryIn, F = s.fixed;
  const S = Math.min(s.savings, Math.max(0, P - F));
  const room = Math.max(0, P - F - S);
  const B = Math.min(sum(s.budgets, b => b.amount), room);
  const R = Math.max(0, room - B);
  const eroded = Math.min(Math.max(0, -s.remaining), S);
  return { P, F, S, B, R, eroded };
}

/**
 * Fin de mois : ce qui peut être affecté. L'épargne prévue n'est versée en entier que si le budget est tenu
 * (sinon elle est réduite du dépassement) ; le reste non dépensé peut être reporté ou mis en cagnotte.
 */
export function closureState(st, mi, now = new Date()) {
  const s = summary(st, mi, now), cl = st.months[mi].closure, al = (cl && cl.allocations) || [];
  const r = s.remaining;
  const T = r >= 0 ? s.savings : Math.max(0, s.savings + r);
  const L = Math.max(0, r);
  return { s, T, L, tLeft: Math.max(0, T - sum(al.filter(a => a.to === 'plan'), a => a.amount)), lLeft: Math.max(0, L - sum(al.filter(a => a.to !== 'plan'), a => a.amount)), done: !!(cl && cl.done) };
}
/** Un mois terminé dont la fin n'a pas encore été traitée (épargne à verser / reste à affecter). */
export const closurePending = (st, mi, now = new Date()) => {
  if (mi >= st.months.length - 1 || mi < 0) return null;
  const c = closureState(st, mi, now);
  return !c.done && (c.tLeft >= 1 || c.lLeft >= 1) ? c : null;
};

/** Répartit une somme d'épargne entre les objectifs (selon le plan du mois, sinon selon leurs besoins). */
export function splitSavings(st, mi, amount, now = new Date()) {
  const open = st.goals.filter(g => (g.saved || 0) < g.target);
  if (!open.length || amount <= 0) return [];
  let weights = (st.months[mi].savings || []).filter(x => !x.off && x.goalId && open.some(g => g.id === x.goalId)).map(x => ({ id: x.goalId, w: x.amount }));
  if (!weights.length) weights = open.map(g => ({ id: g.id, w: goalMonthly(g, now) }));
  let tot = sum(weights, x => x.w);
  if (!tot) { weights = [{ id: open[0].id, w: 1 }]; tot = 1; }
  const split = weights.map(x => { const g = st.goals.find(z => z.id === x.id); return { id: x.id, cap: g.target - (g.saved || 0), amount: round2(Math.min(g.target - (g.saved || 0), amount * x.w / tot)) }; });
  // le centime d'arrondi va au premier objectif qui peut l'absorber
  const diff = round2(amount - sum(split, x => x.amount));
  if (Math.abs(diff) >= 0.01) { const t = split.find(x => x.amount + diff <= x.cap + 1e-9 && x.amount + diff > 0); if (t) t.amount = round2(t.amount + diff); }
  return split.map(({ id, amount: a }) => ({ id, amount: a })).filter(x => x.amount > 0);
}

/* ---------- Migration des anciennes sauvegardes (calendrier / jour de paie) vers les mois par salaire ---------- */
export function migrate(old, now = new Date()) {
  const st = { ...old };
  const startDay = old.startDay || 1;
  const labelOf = d => { let y = d.getFullYear(), m = d.getMonth(); if (startDay > 1 && d.getDate() >= startDay) { m++; if (m > 11) { m = 0; y++; } } return { y, m }; };
  const rangeOf = (y, m) => startDay <= 1 ? { start: new Date(y, m, 1) } : { start: new Date(y, m - 1, startDay) };
  const incomes = old.incomes || [];
  const topIncome = incomes.slice().sort((a, b) => b.amount - a.amount)[0];
  st.salary = { label: (topIncome && topIncome.label) || 'Salaire', amount: topIncome ? topIncome.amount : 0 };

  const months = [];
  if (old.onboarded) {
    const keys = new Set((old.expenses || []).map(e => { const l = labelOf(parseISO(e.date)); return periodKey(l.y, l.m); }));
    const c = labelOf(now), currentKey = periodKey(c.y, c.m);
    keys.add(currentKey);
    const snaps = old.snapshots || {};
    const live = { incomes, fixed: old.fixed || [], budgets: old.budgets || [], savings: sum(old.goals || [], g => goalMonthly(g, now)) };
    for (const key of [...keys].sort()) {
      const [y, mm] = key.split('-').map(Number);
      const start = rangeOf(y, mm - 1).start;
      const later = Object.keys(snaps).filter(k => k > key).sort()[0];
      const sit = snaps[key] || (key < currentKey && later ? snaps[later] : live);
      const sorted = (sit.incomes || []).slice().sort((a, b) => b.amount - a.amount);
      const isCurrent = key === currentKey;
      const goalItems = (old.goals || []).filter(g => (g.saved || 0) < g.target).map(g => ({ id: uid(), goalId: g.id, label: g.label, amount: round2(goalMonthly(g, now)) })).filter(x => x.amount > 0);
      const split = isCurrent && Math.abs(sum(goalItems, x => x.amount) - (sit.savings || 0)) < 0.5;
      months.push({
        id: uid(), start: iso(start), validated: true,
        salary: sorted[0] ? { label: sorted[0].label, amount: sorted[0].amount } : { label: 'Salaire', amount: 0 },
        extras: sorted.slice(1).map(i => ({ id: uid(), label: i.label, amount: i.amount, date: iso(start) })),
        charges: (sit.fixed || []).filter(f => !f.until || f.until >= key).map(f => ({ id: uid(), srcId: f.id, label: f.label, amount: f.amount, cat: f.cat || 'indispensable', day: f.day || null, until: f.until || '' })),
        budgets: (sit.budgets || []).map(b => ({ id: b.id, label: b.label, amount: b.amount })),
        savings: split ? goalItems : (sit.savings > 0 ? [{ id: uid(), goalId: null, label: 'Épargne', amount: sit.savings }] : []),
        closure: (old.closures || {})[key] || (isCurrent ? null : { done: true, allocations: [] }),
      });
    }
    // épargne : le modèle courant sert aussi de salaire attendu
    if (months.length) st.salary.amount = months[months.length - 1].salary.amount || st.salary.amount;
  }
  delete st.incomes; delete st.startDay; delete st.snapshots; delete st.closures;
  st.months = months;
  st.v = 3;
  return st;
}

/** Notes et conseils — { tone: good | warn | info, text }. */
export function insights(st, s) {
  const out = [];
  const add = (tone, text) => out.push({ tone, text });
  if (!s.income) return [{ tone: 'info', text: 'Saisis ton salaire pour obtenir des conseils personnalisés.' }];

  if (s.budget < 0) {
    add('warn', `Tes mensualités${s.savings > 0 ? ' et ton épargne prévue' : ''} dépassent tes revenus de ${eur(-s.budget)}. Réduis une charge ou allonge le délai d’un objectif.`);
  } else {
    add('info', `Après tes mensualités${s.savings > 0 ? ' et ton épargne prévue' : ''}, il te reste ${eur(s.budget)} à dépenser sur ce mois.`);
  }
  if (s.carryIn > 0) add('good', `Tu as reporté ${eur(s.carryIn)} du mois dernier : ça gonfle ton budget de ce mois.`);
  const fixedShare = s.fixed / s.income;
  if (fixedShare > 0.5) add('warn', `Tes mensualités pèsent ${pct(fixedShare)} de tes revenus. Le repère classique est 50 % maximum.`);
  else if (s.fixed > 0) add('good', `Tes mensualités ne représentent que ${pct(fixedShare)} de tes revenus : bonne marge de manœuvre.`);

  const saveRate = s.savings / s.income;
  if (st.goals.length && saveRate >= 0.2) add('good', `Tu mets ${pct(saveRate)} de ton revenu de côté : au-dessus du repère des 20 %. Bravo !`);
  else if (st.goals.length && saveRate > 0) add('info', `Tu épargnes ${pct(saveRate)} de ton revenu. Viser 20 % est un bon cap quand c’est possible.`);
  if (!st.goals.length) add('info', 'Définis un objectif d’épargne pour donner un but concret à ton budget.');

  for (const g of st.goals) {
    if (g.saved >= g.target) add('good', `Objectif « ${g.label} » atteint ! 🎉`);
    else if (g.deadline && monthsLeft(g.deadline, new Date()) <= 2) add('warn', `« ${g.label} » arrive à échéance : il reste ${eur(g.target - g.saved)} à mettre de côté.`);
  }

  if (s.budget > 0) {
    const al = allocation(s);
    if (s.savings > 0 && al.eroded > 0) add('warn', `Tu entames ton épargne prévue : ${eur(al.eroded)} sur ${eur(al.S)}. Elle ne sera versée qu’en partie à la fin du mois.`);
    if (s.remaining < 0) add('warn', `Tu as dépassé ton budget du mois de ${eur(-s.remaining)}. Garde seulement les besoins jusqu’au prochain salaire.`);
    else if (s.isCurrent && s.spent > 0) {
      if (s.spent > s.expected * 1.1) add('warn', `Tu dépenses plus vite que prévu : ${eur(s.spent - s.expected)} au-dessus du rythme idéal. Il te reste ${eur(s.perDay)} par jour.`);
      else add('good', `Tu es dans les clous : ${eur(Math.max(0, s.expected - s.spent))} sous le rythme idéal du mois.`);
    }
    if (s.spent > 0 && s.byType.plaisir / s.spent > 0.4) add('warn', `Les plaisirs représentent ${pct(s.byType.plaisir / s.spent)} de tes dépenses du mois. Pas de culpabilité, mais garde un œil dessus.`);
    if (s.byType.imprevu > 0) add('info', `${eur(s.byType.imprevu)} d’imprévus ce mois-ci. Un matelas de sécurité t’évite de puiser dans tes objectifs.`);
  }
  for (const b of s.budgets) {
    const r = b.spent / b.amount;
    if (r > 1) add('warn', `Budget « ${b.label} » dépassé de ${eur(b.spent - b.amount)}.`);
    else if (r >= 0.8 && s.isCurrent) add('warn', `Budget « ${b.label} » consommé à ${pct(r)} : il te reste ${eur(b.amount - b.spent)}.`);
  }
  const bsum = sum(s.budgets, b => b.amount);
  if (s.budget > 0 && bsum > s.budget) add('warn', `Tes budgets cumulés (${eur(bsum)}) dépassent ce que tu peux dépenser (${eur(s.budget)}). Revois-les à la baisse.`);
  const topCat = Object.entries(s.plaisirByCat).sort((a, b) => b[1] - a[1])[0];
  if (topCat) add('info', `Ton premier poste de plaisir : ${topCat[0]} (${eur(topCat[1])}, soit ${pct(topCat[1] / s.byType.plaisir)} de tes plaisirs).`);
  if (s.fixedByCat.loisirs > 0) add('info', `Tes abonnements et activités de loisirs coûtent ${eur(s.fixedByCat.loisirs)} par mois, soit ${eur(s.fixedByCat.loisirs * 12)} par an.`);
  const ending = s.charges.filter(f => f.until && f.until >= s.key).sort((a, b) => a.until.localeCompare(b.until))[0];
  if (ending) add('info', `Dès la fin de « ${ending.label} » (${fmtMonth(ending.until)}), tu récupères ${eur(ending.amount)} par mois.`);
  const ORDER = { warn: 0, good: 1, info: 2 };
  return out.sort((a, b) => ORDER[a.tone] - ORDER[b.tone]);
}

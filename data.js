import { vaultGet } from './security.js?v=a1';
import { getGh } from './store.js?v=a1';
import { getFile, GhError } from './github.js?v=a1';
export const V = 'a1';
// ডেটার "Storage" স্তর: GitHub থেকে তিন ফাইল এনে ফোনে একটি কাজের কপি রাখে।
// অ্যাপ যে ঘর চেনে না, সেগুলো যেমন আছে তেমনই থাকে (কখনো মোছা হয় না)।
const WC = 'jn.wc.v1';
export const FILES = { jobs: 'jobs.json', ads: 'ads.json', settings: 'settings.json' };
const SUPPORTED = 1;
const blank = () => ({ jobs: 0, ads: 0, settings: 0 });

let wc = (() => { try { const o = JSON.parse(localStorage.getItem(WC)); if (o && o.data && o.sha) return o; } catch (e) { /* কিছু নেই */ } return null; })();
const persist = () => localStorage.setItem(WC, JSON.stringify(wc));
const cfgKey = c => [c.user, c.repo, c.branch, c.folder].join('/');

export const hasData = () => !!wc;
export const getWC = () => wc;
export const dirtyCount = () => wc ? wc.dirty.jobs + wc.dirty.ads + wc.dirty.settings : 0;
export const sameRepo = () => !wc || wc.cfg === cfgKey(getGh());
export function discard() { localStorage.removeItem(WC); wc = null; }

export function parseFile(name, text) {
  let o; try { o = JSON.parse(text); } catch (e) { throw new GhError('format', name + ': JSON পড়া যায়নি'); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new GhError('format', name);
  if (name === FILES.jobs && !Array.isArray(o.jobs)) throw new GhError('format', name + ': jobs তালিকা নেই');
  if (name === FILES.ads && (!o.slots || typeof o.slots !== 'object')) throw new GhError('format', name + ': slots নেই');
  return o;
}

export async function pull() {
  const token = await vaultGet('token');
  if (!token) throw new GhError('notoken');
  const cfg = getGh(), data = {}, sha = {}, warn = [];
  for (const [k, name] of Object.entries(FILES)) {
    const f = await getFile(token, cfg, name);
    data[k] = parseFile(name, f.text); sha[k] = f.sha;
    if (typeof data[k].version === 'number' && data[k].version > SUPPORTED) warn.push(name + '-এর সংস্করণ অ্যাপের চেনা সংস্করণের চেয়ে নতুন। সাবধানে বদলান।');
  }
  wc = { data, sha, at: Date.now(), dirty: blank(), warn, cfg: cfgKey(cfg) };
  persist();
  return wc;
}

export function stats() {
  if (!wc) return null;
  const jobs = wc.data.jobs.jobs, slots = Object.values(wc.data.ads.slots);
  const pub = jobs.filter(j => j && j.status === 'published').length;
  return {
    published: pub, draft: jobs.length - pub, total: jobs.length,
    samples: jobs.filter(j => j && j.sample === true).length,
    adsOn: slots.filter(s => s && s.enabled === true && typeof s.code === 'string' && s.code.trim()).length,
    adsAll: slots.length, updated: wc.data.jobs.updated || ''
  };
}

'use strict';


const STATS = ['str', 'dex', 'con', 'wis', 'int', 'cha'];
const MAX_STAT_POINTS = 30;
const MAX_FREE_SKILL_POINTS = 5;
const MAX_ABILITY_SP = 5;
const TAGS_BLOCKED_WITH_AOE = ['Multi-Attack', 'Stun', 'Knockback'];

const form = document.getElementById('sheet');
const abilityList = document.getElementById('abilityList');
const abilityTemplate = document.getElementById('abilityTemplate');

let characterId = makeId();
let lastHpMax = null;
let lastSpMax = null;
let saveTimer = null;

// The form controls hold the character data, so there is no separate copy that can get out of sync.
// Each control is found by its name attribute.
const field = name => form.elements[name];
const byId = id => document.getElementById(id);
const number = name => Number(field(name).value) || 0;
const selectedOption = select => select.options[select.selectedIndex];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const signed = value => (value > 0 ? '+' + value : String(value));

function makeId() {
  return crypto.randomUUID ? crypto.randomUUID() : 'c' + Date.now() + Math.random().toString(36).slice(2);
}

// "History:2,Acrobatics:1" -> { History: 2, Acrobatics: 1 }
function parsePairs(text) {
  const pairs = {};
  (text || '').split(',').filter(Boolean).forEach(part => {
    const [key, value] = part.split(':');
    pairs[key.trim()] = Number(value);
  });
  return pairs;
}

// ---------- Setup ----------

// Copies the shared <template> option lists into every select that asks for one.
function fillSelects() {
  document.querySelectorAll('select[data-options]').forEach(select => {
    const template = byId(select.dataset.options);
    select.append(template.content.cloneNode(true));
  });
}

const tagCosts = {};
function readTagCosts() {
  const picker = abilityTemplate.content.querySelector('.tag-picker');
  [...picker.options].filter(option => option.dataset.cost).forEach(option => {
    tagCosts[option.value] = Number(option.dataset.cost);
  });
}

// ---------- Rules ----------

function calculate() {
  const race = selectedOption(field('race'));
  const role = selectedOption(field('role'));

  const bonus = {};
  STATS.forEach(stat => { bonus[stat] = 0; });
  bonus[role.dataset.stat] += 2;
  bonus[field('roleBonus').value] += 1;

  const raceStats = parsePairs(race.dataset.stats);
  Object.keys(raceStats).forEach(stat => { bonus[stat] += raceStats[stat]; });
  if (race.dataset.any) bonus[field('raceBonus').value] += 1;

  const total = {};
  const modifier = {};
  STATS.forEach(stat => {
    total[stat] = number('stat_' + stat) + bonus[stat];
    modifier[stat] = total[stat] - 5;
  });

  // Skill bonuses from Life Professions and race
  const skillBonus = {};
  const addSkill = (skill, amount) => { skillBonus[skill] = (skillBonus[skill] || 0) + amount; };
  const lifeSlots = Number(race.dataset.lifeSlots || 2);
  const lifeProblems = [];

  for (let slot = 1; slot <= lifeSlots; slot++) {
    const profession = selectedOption(field('life' + slot));
    const pick = field('life' + slot + 'pick').value;
    const skills = parsePairs(profession.dataset.skills);
    Object.keys(skills).forEach(skill => {
      const target = skill === '*' ? pick : skill;
      if (target) addSkill(target, skills[skill]);
      else lifeProblems.push(profession.value);
    });
  }
  const raceSkills = parsePairs(race.dataset.skills);
  Object.keys(raceSkills).forEach(skill => addSkill(skill, raceSkills[skill]));
  if (race.dataset.pick && field('racePick').value) addSkill(field('racePick').value, 2);

  // Armor
  let armorLevel = Number(role.dataset.armor);
  if (race.dataset.armorBonus && role.value !== 'Frontline') armorLevel += 1;
  armorLevel = Math.min(3, armorLevel);

  if (selectedOption(field('armor')).dataset.level > armorLevel) {
    field('armor').selectedIndex = armorLevel - 1;
  }
  const armor = selectedOption(field('armor'));
  const armorClass = armor.dataset.fixed
    ? Number(armor.dataset.fixed)
    : Math.min(15, Number(armor.dataset.ac) + modifier.dex);

  return {
    race, role, bonus, total, modifier, skillBonus, lifeSlots, lifeProblems, armorLevel, armorClass,
    hpMax: 25 + total.con + 2 * Math.max(0, modifier.con),
    spMax: 20 + Number(race.dataset.sp || 0),
    social: Math.min(1000, 100 + 100 * total.cha),
    pointsSpent: STATS.reduce((sum, stat) => sum + number('stat_' + stat), 0),
  };
}

function abilityCost(card) {
  return [...card.querySelectorAll('.chip')].reduce((sum, chip) => sum + tagCosts[chip.dataset.tag], 0);
}

// ---------- Drawing the sheet ----------

function render() {
  const c = calculate();

  // Notes and fields that depend on race and role
  byId('raceNote').textContent = c.race.dataset.note;
  byId('roleNote').textContent = c.role.dataset.note;
  byId('raceBonusField').hidden = !c.race.dataset.any;
  byId('racePickField').hidden = !c.race.dataset.pick;
  byId('lifeRow3').hidden = c.lifeSlots < 3;
  limitRacePick(c.race.dataset.pick);

  // Armor: lock out classes the role can't wear
  [...field('armor').options].forEach(option => { option.disabled = Number(option.dataset.level) > c.armorLevel; });

  // Life profession skill pickers only show when the profession grants a free choice
  for (let slot = 1; slot <= 3; slot++) {
    const profession = selectedOption(field('life' + slot));
    field('life' + slot + 'pick').hidden = !('*' in parsePairs(profession.dataset.skills));
  }

  // Stat table
  STATS.forEach(stat => {
    byId('bonus_' + stat).textContent = signed(c.bonus[stat]);
    byId('total_' + stat).textContent = c.total[stat];
    byId('mod_' + stat).textContent = signed(c.modifier[stat]);
  });
  byId('pointsSpent').textContent = c.pointsSpent;
  byId('pointsSpent').classList.toggle('over', c.pointsSpent > MAX_STAT_POINTS);

  // Skill table
  let freeUsed = 0;
  document.querySelectorAll('#skillRows tr').forEach(row => {
    const skill = row.dataset.skill;
    const free = number('skill_' + skill);
    const bonus = (c.skillBonus[skill] || 0) + free;
    freeUsed += free;
    row.querySelector('.bonus').textContent = signed(bonus);
    row.querySelector('.check').textContent = signed(bonus + c.modifier[row.dataset.stat]);
  });
  byId('freeUsed').textContent = freeUsed;
  byId('freeUsed').classList.toggle('over', freeUsed > MAX_FREE_SKILL_POINTS);

  renderPortrait();
  renderVitals(c);
  renderAbilities();
  renderWarnings(c, freeUsed);
}

function renderPortrait() {
  const portrait = field('portrait').value;
  const image = byId('portraitImg');
  if (image.getAttribute('src') !== portrait) {
    if (portrait) image.src = portrait;
    else image.removeAttribute('src');
  }
  image.hidden = !portrait;
  byId('portraitHint').hidden = Boolean(portrait);
  byId('portraitRemove').hidden = !portrait;
}

function renderVitals(c) {
  const hp = field('hp');
  const sp = field('sp');
  hp.max = c.hpMax;
  sp.max = c.spMax;

  // A full bar stays full when the maximum changes, and an empty field starts full.
  // This is skipped while the person is typing in that field.
  const refill = (input, previousMax, newMax) => {
    if (document.activeElement === input) return;
    if (input.value === '' || Number(input.value) === previousMax) input.value = newMax;
  };
  refill(hp, lastHpMax, c.hpMax);
  refill(sp, lastSpMax, c.spMax);
  lastHpMax = c.hpMax;
  lastSpMax = c.spMax;

  byId('hpMax').textContent = c.hpMax;
  byId('spMax').textContent = c.spMax;
  byId('hpBar').style.width = (100 * clamp(Number(hp.value) || 0, 0, c.hpMax) / c.hpMax) + '%';
  byId('spBar').style.width = (100 * clamp(Number(sp.value) || 0, 0, c.spMax) / c.spMax) + '%';
  byId('ac').textContent = c.armorClass;
  byId('social').textContent = c.social;
  byId('subtitle').textContent = field('race').value + ' ' + field('role').value;
}

function renderAbilities() {
  abilityList.querySelectorAll('.ability').forEach(card => {
    const cost = abilityCost(card);
    const label = card.querySelector('.ability-cost');
    label.textContent = cost + ' / ' + MAX_ABILITY_SP + ' SP';
    label.classList.toggle('over', cost > MAX_ABILITY_SP);
  });
}

function renderWarnings(c, freeUsed) {
  const warnings = [];

  if (c.pointsSpent > MAX_STAT_POINTS) warnings.push(`You spent ${c.pointsSpent} of ${MAX_STAT_POINTS} stat points.`);
  if (freeUsed > MAX_FREE_SKILL_POINTS) warnings.push(`You used ${freeUsed} of ${MAX_FREE_SKILL_POINTS} free skill points.`);
  if (c.lifeProblems.length) warnings.push('Choose a skill for each Life Profession that grants one.');
  if (c.race.dataset.noRole === field('role').value) warnings.push(`${field('race').value} cannot take the ${field('role').value} role.`);

  // Resistances: Immune counts as two resistances, Vulnerable as two weaknesses
  const resistanceSelects = [...document.querySelectorAll('select[name^="res_"]')];
  const count = kind => resistanceSelects.filter(select => select.value === kind).length;
  const resistances = count('resistant') + 2 * count('immune');
  const weaknesses = count('weak') + 2 * count('vulnerable');
  if (resistances > 2) warnings.push('You can have at most two resistances (Immune counts as two).');
  if (weaknesses !== resistances) warnings.push('Every resistance needs a matching weakness (Vulnerable counts as two).');
  if (count('vulnerable') && !count('immune')) warnings.push('Vulnerable can only be taken together with Immune.');
  if (count('immune')) warnings.push('Immunity needs officer approval and lore to back it up.');

  abilityList.querySelectorAll('.ability').forEach((card, index) => {
    const name = card.querySelector('.ability-name').value || 'Ability ' + (index + 1);
    const tags = [...card.querySelectorAll('.chip')].map(chip => chip.dataset.tag);
    if (tags.includes('Custom')) warnings.push(`${name} uses a Custom tag, which needs officer approval.`);
    if (abilityCost(card) > MAX_ABILITY_SP) warnings.push(`${name} costs more than ${MAX_ABILITY_SP} SP.`);
    if (tags.filter(tag => tag === 'Multi-Attack').length > 2) warnings.push(`${name} can only take Multi-Attack twice.`);
    if (tags.includes('Area of Effect') && tags.some(tag => TAGS_BLOCKED_WITH_AOE.includes(tag))) {
      warnings.push(`${name} combines Area of Effect with Multi-Attack, Stun or Knockback.`);
    }
  });

  byId('warnings').innerHTML = '';
  warnings.forEach(text => {
    const item = document.createElement('li');
    item.textContent = text;
    byId('warnings').append(item);
  });
}

// Miqo’te and Lalafell can only pick a skill from their own stat category
function limitRacePick(stat) {
  const select = field('racePick');
  select.querySelectorAll('optgroup').forEach(group => { group.disabled = Boolean(stat) && group.dataset.stat !== stat; });
  const current = selectedOption(select);
  const inRightGroup = current && current.parentElement.dataset.stat === stat;
  if (stat && !inRightGroup) {
    select.value = select.querySelector(`optgroup[data-stat="${stat}"] option`).value;
  }
}

// ---------- Portrait ----------

// Center-crops the image to 4:5 and shrinks it, so the saved character stays small.
// The results are stored as text in hidden fields like every other value.
function cropToDataUrl(image, width, height, quality) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  canvas.getContext('2d').drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
  return canvas.toDataURL('image/jpeg', quality);
}

function loadPortrait(file) {
  const image = new Image();

  image.onload = () => {
    field('portrait').value = cropToDataUrl(image, 400, 500, 0.85);
    // A tiny copy for the roster list, which would be too heavy with full portraits
    field('portraitThumb').value = cropToDataUrl(image, 80, 100, 0.7);
    URL.revokeObjectURL(image.src);
    render();
    queueSave();
  };
  image.onerror = () => setStatus('Could not read that image');
  image.src = URL.createObjectURL(file);
}

// ---------- Abilities ----------

function addAbility(data = { name: '', desc: '', tags: [] }) {
  const card = abilityTemplate.content.firstElementChild.cloneNode(true);
  card.querySelector('.ability-name').value = data.name;
  card.querySelector('.ability-desc').value = data.desc;
  data.tags.forEach(tag => addTag(card, tag));
  abilityList.append(card);
}

function addTag(card, tag) {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'chip';
  chip.dataset.tag = tag;
  chip.title = 'Remove tag';
  chip.textContent = `${tag} (${tagCosts[tag]} SP) ×`;
  card.querySelector('.tags').append(chip);
}

// ---------- Saving and loading ----------

function collect() {
  const data = { id: characterId, updated: Date.now(), abilities: [] };
  [...form.elements].forEach(element => {
    if (element.name) data[element.name] = element.value;
  });
  abilityList.querySelectorAll('.ability').forEach(card => {
    data.abilities.push({
      name: card.querySelector('.ability-name').value,
      desc: card.querySelector('.ability-desc').value,
      tags: [...card.querySelectorAll('.chip')].map(chip => chip.dataset.tag),
    });
  });
  return data;
}

function apply(data) {
  form.reset();
  field('portrait').value = '';
  field('portraitThumb').value = '';
  characterId = data.id || makeId();
  [...form.elements].forEach(element => {
    if (element.name && data[element.name] !== undefined) element.value = data[element.name];
  });
  abilityList.innerHTML = '';
  (data.abilities || []).forEach(addAbility);
  lastHpMax = null;
  lastSpMax = null;
  render();
}

function setStatus(text) {
  byId('status').textContent = text;
}

// The server is the only place characters are stored. Edits are saved a moment after
// the person stops typing, and one save runs at a time.
let isDirty = false;
let isSaving = false;
let saveAgain = false;

async function save() {
  clearTimeout(saveTimer);
  if (isSaving) {
    saveAgain = true;
    return;
  }

  isSaving = true;
  isDirty = false;
  setStatus('Saving…');

  try {
    const data = collect();
    await Auth.api(`/api/characters/${encodeURIComponent(data.id)}`, { method: 'PUT', body: data });
    rememberIdInAddress(data.id);
    setStatus(isDirty ? 'Unsaved changes' : 'Saved');
  } catch (error) {
    isDirty = true;
    handleSaveError(error);
  } finally {
    isSaving = false;
  }

  if (saveAgain) {
    saveAgain = false;
    save();
  }
}

function handleSaveError(error) {
  console.error(error, error.fields);
  if (error.status === 401) {
    Auth.requireLogin();
  } else if (error.status === 400) {
    setStatus('The server rejected this sheet');
  } else {
    setStatus('Save failed, trying again soon');
    saveTimer = setTimeout(save, 10000);
  }
}

function queueSave() {
  isDirty = true;
  setStatus('Unsaved changes');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 800);
}

// Waits for a save in progress, then saves anything still waiting
async function flushSave() {
  while (isSaving) await new Promise(resolve => setTimeout(resolve, 100));
  if (isDirty) await save();
}

// A new character gets its address after the first save, so reloading the page finds it again
function rememberIdInAddress(id) {
  if (!new URLSearchParams(location.search).get('id')) {
    history.replaceState(null, '', '?id=' + encodeURIComponent(id));
  }
}

// ---------- Loading from the server ----------

function showSheet(statusText) {
  byId('loadState').hidden = true;
  form.hidden = false;
  setStatus(statusText);
}

function showLoadProblem(message) {
  byId('loadMessage').textContent = message;
  byId('loadActions').hidden = false;
}

async function loadCharacter() {
  const id = new URLSearchParams(location.search).get('id');

  // No id in the address means a new character. It reaches the server on the first save.
  if (!id) {
    apply({});
    showSheet('');
    return;
  }

  byId('loadActions').hidden = true;
  byId('loadMessage').textContent = 'Loading your character…';
  // The free Render plan puts the server to sleep, so the first request can take a minute
  const wakeNotice = setTimeout(() => {
    byId('loadMessage').textContent = 'Waking the server up. This can take up to a minute.';
  }, 4000);

  try {
    const data = await Auth.api(`/api/characters/${encodeURIComponent(id)}`);
    apply(data.character);
    showSheet('Saved');
  } catch (error) {
    console.error(error);
    if (error.status === 401) Auth.requireLogin();
    else if (error.status === 404) showLoadProblem('That character was not found. It may have been deleted.');
    else showLoadProblem(error.message);
  } finally {
    clearTimeout(wakeNotice);
  }
}

// ---------- Events ----------

// Any edit anywhere in the form redraws the derived numbers and queues a save
form.addEventListener('input', () => { render(); queueSave(); });

// Numbers snap back into their allowed range once the person leaves the field
form.addEventListener('change', event => {
  const input = event.target;

  if (input.classList.contains('tag-picker')) {
    if (input.value) addTag(input.closest('.ability'), input.value);
    input.value = '';
  } else if (input.type === 'number' && input.value !== '') {
    const min = input.min === '' ? -Infinity : Number(input.min);
    const max = input.max === '' ? Infinity : Number(input.max);
    input.value = clamp(Math.round(Number(input.value)), min, max);
  }
  render();
  queueSave();
});

form.addEventListener('click', event => {
  const chip = event.target.closest('.chip');
  const removeButton = event.target.closest('.remove-ability');
  if (chip) chip.remove();
  if (removeButton) removeButton.closest('.ability').remove();
  if (chip || removeButton) { render(); queueSave(); }
});

byId('portraitBtn').addEventListener('click', () => byId('portraitFile').click());
byId('portraitFile').addEventListener('change', event => {
  if (event.target.files[0]) loadPortrait(event.target.files[0]);
  event.target.value = '';
});
byId('portraitRemove').addEventListener('click', () => {
  field('portrait').value = '';
  field('portraitThumb').value = '';
  render();
  queueSave();
});

byId('addAbilityBtn').addEventListener('click', () => { addAbility(); render(); queueSave(); });
byId('saveBtn').addEventListener('click', save);
byId('retryBtn').addEventListener('click', loadCharacter);

byId('newBtn').addEventListener('click', async () => {
  await flushSave();
  if (isDirty && !confirm('Your latest changes could not be saved. Leave anyway?')) return;
  isDirty = false;
  location.href = 'character.html';
});

// Warn before closing the tab while changes are unsaved, and save when the tab is hidden
window.addEventListener('beforeunload', event => {
  if (isDirty || isSaving) event.preventDefault();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && isDirty) save();
});

// ---------- Start ----------

fillSelects();
readTagCosts();

// character.html already sent logged-out visitors away. This check only stops the page from
// asking the server for anything in the moment before that redirect happens.
if (Auth.isLoggedIn()) loadCharacter();
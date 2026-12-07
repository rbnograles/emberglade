import { describe, it, expect } from 'vitest';
import { ALL_SKILL_NODES, describe as skillDescription } from '../../src/game/progression/skilltree.js';
import { Progress } from '../../src/game/progression/progress.js';
import { chronicleSkills, SKILL_FAMILIES } from '../../src/ui/story/chronicle-skills.js';

describe('Chronicle skill catalog', () => {
  it('includes every active and passive across every skill family', () => {
    const entries = chronicleSkills(new Progress());
    expect(entries.map(entry => entry.node.id)).toEqual(ALL_SKILL_NODES.map(node => node.id));
    expect(SKILL_FAMILIES.map(family => family.id)).toEqual([...new Set(ALL_SKILL_NODES.map(node => node.branch))]);
    expect(entries.filter(entry => entry.node.active)).toHaveLength(55);
  });

  it('previews locked skills without learning them, spending points, or assigning slots', () => {
    const progress = new Progress();
    const before = JSON.stringify(progress);
    const entries = chronicleSkills(progress);
    const divine = entries.find(entry => entry.node.id === 'divine_departure');
    expect(divine.state).toBe('Locked');
    expect(divine.requirement).toContain('Master Kaien');
    expect(divine.description).toBe(skillDescription(divine.node, 1));
    expect(JSON.stringify(progress)).toBe(before);
  });

  it('reports learned rank effects and automatically granted guild arts from real progression', () => {
    const progress = new Progress({ level: 1000, skills: { mend: 2 } }, { guildRank: 'S' });
    const entries = chronicleSkills(progress);
    const mend = entries.find(entry => entry.node.id === 'mend');
    expect(mend.state).toBe('Learned');
    expect(mend.rank).toBe(2);
    expect(mend.description).toBe(skillDescription(mend.node, 2));
    expect(entries.find(entry => entry.node.id === 's_hero_descent').learned).toBe(true);
    const decree = entries.find(entry => entry.node.id === 'ex_decree');
    expect(decree.learned).toBe(false);
    expect(decree.requirement).toContain('rank EX');
  });

  it('combines family, type, learned status and search filters', () => {
    const progress = new Progress({ skills: { mend: 1 } });
    expect(chronicleSkills(progress, { branch: 'survivor', type: 'active', status: 'learned', search: ' MEND ' })
      .map(entry => entry.node.id)).toEqual(['mend']);
    expect(chronicleSkills(progress, { type: 'passive' }).every(entry => !entry.node.active)).toBe(true);
    expect(chronicleSkills(progress, { status: 'unlearned' }).every(entry => !entry.learned)).toBe(true);
    expect(chronicleSkills(progress, { search: 'Kaien' }).some(entry => entry.node.id === 'divine_departure')).toBe(true);
    expect(chronicleSkills(progress, { search: 'no-matching-skill' })).toEqual([]);
  });
});

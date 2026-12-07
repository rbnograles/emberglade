import { ALL_SKILL_NODES, branchOf, skillElement, SKILL_ELEMENTS, TIER_NAMES, describe, activeCost } from '../../game/progression/skilltree.js';

export const SKILL_FAMILIES = [...new Set(ALL_SKILL_NODES.map(node => node.branch))]
  .map(id => ({ id, ...branchOf(ALL_SKILL_NODES.find(node => node.branch === id)) }));

/**
 * How: Projects authoritative skill definitions and learned ranks into filtered reference entries.
 * Why: The Chronicle needs complete skill information without changing progression or loadouts.
 * Benefits: Includes passive, quest, rank, and EX arts with their real unlock requirements.
 * @param {import('../../game/progression/progress.js').Progress} progress - Current character progression.
 * @param {{search?: string, branch?: string, type?: string, status?: string}} filters - Catalog filters.
 * @returns {Array<object>} Skill entries for the Chronicle reader.
 */
export function chronicleSkills(progress, { search = '', branch = 'all', type = 'all', status = 'all' } = {}) {
  const query = search.trim().toLowerCase();
  return ALL_SKILL_NODES.map(node => {
    const rank = progress.rank(node.id), family = branchOf(node), element = SKILL_ELEMENTS[skillElement(node)];
    const learned = rank > 0;
    const state = learned ? (rank >= node.ranks ? 'Mastered' : 'Learned') : (progress.canLearn(node.id) ? 'Available' : 'Locked');
    const requirement = node.questPath ? `Earned through ${node.questPath}.`
      : node.granted ? `Granted at Adventurers' Guild rank ${node.grantedRank ?? 'EX'}.`
      : `Level ${node.level} · ${node.cost} skill point${node.cost === 1 ? '' : 's'} per rank`
        + (node.tier > 0 ? ` · Learn a skill in tier ${TIER_NAMES[node.tier - 1]} of ${family.name}.` : '.');
    return { node, rank, family, element, learned, state, requirement,
      description: describe(node, rank || 1),
      casting: node.active ? activeCost(node, rank || 1) : null,
      blocker: !learned ? progress.blocker(node.id) : '',
    };
  }).filter(entry => (branch === 'all' || entry.node.branch === branch)
    && (type === 'all' || !!entry.node.active === (type === 'active'))
    && (status === 'all' || entry.learned === (status === 'learned'))
    && (!query || [entry.node.name, entry.family.name, entry.element.name, entry.description, entry.requirement]
      .some(value => value.toLowerCase().includes(query))));
}

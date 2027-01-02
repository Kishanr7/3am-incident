// Feature tests take an exact setup name. xtest also accepts part of a profile label.
module.exports = function selectProfiles(profiles, filter, { matchLabels = false } = {}) {
  if (filter === undefined) return profiles;
  const selected = filter.trim() ? profiles.filter(([name, label]) =>
    name === filter || (matchLabels && label.toLowerCase().includes(filter.toLowerCase()))) : [];
  if (!selected.length) {
    const choices = [...new Set(profiles.map(([name]) => name))];
    if (matchLabels) choices.push(...profiles.map(([, label]) => label));
    console.error('No setups matched ' + JSON.stringify(filter) + '. Available: ' + choices.join(', '));
    process.exit(1);
  }
  return selected;
};

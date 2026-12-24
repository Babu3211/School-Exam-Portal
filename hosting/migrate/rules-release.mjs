// Which Rules Firebase uses now, and switching them. The earlier version stays stored in Firebase for going back.
export function rulesRelease(call, project) {
  const base = 'https://firebaserules.googleapis.com/v1/', name = `projects/${project}/releases/cloud.firestore`;
  return {current: async () => { const r = await call(base + name), s = await call(base + r.rulesetName); return {id: r.rulesetName.split('/').at(-1), text: s.source.files[0].content}; },
    activate: async text => { const s = await call(`${base}projects/${project}/rulesets`, {source: {files: [{name: 'firestore.rules', content: text}]}}); await call(base + name, {release: {name, rulesetName: s.name}}, 'PATCH'); return s.name.split('/').at(-1); }};
}

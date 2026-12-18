const calendar = ['date', 'time', 'weekday'];
export function telegramTemplate(source: string, values: ReadonlyMap<string, string> = new Map()) {
  const fields = new Set<string>();
  let error = '';
  let dynamic = false;
  const text = source.replace(
    /\{\{([A-Za-z][A-Za-z0-9_]{0,31})\}\}/g,
    (token: string, name: string) => {
      if (calendar.includes(name)) {
        dynamic = true;
        return token;
      }
      fields.add(name);
      const value = values.get(name);
      if (!value?.trim()) error = 'Fill in the message fields.';
      if (value?.includes('{') || value?.includes('}'))
        error = 'Field values cannot include braces.';
      return value ?? '';
    },
  );
  const worst = text
    .replace(/\{\{date\}\}/g, '0000-00-00')
    .replace(/\{\{time\}\}/g, '00:00')
    .replace(/\{\{weekday\}\}/g, 'Wednesday');
  if (worst.includes('{{') || worst.includes('}}')) error = 'Use simple fields such as {{name}}.';
  if (fields.size > 8) error = 'Use up to eight fields.';
  if (worst.length > 4096 || text.length > 4096) error = 'Shorten the message to 4096 characters.';
  if (!source.trim()) error = 'Enter a message.';
  return { text, dynamic, error, fields: [...fields].slice(0, 8) };
}
export function telegramAt(text: string, instant: Date, zone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    weekday: 'long',
  }).formatToParts(instant);
  const p = Object.fromEntries(parts.map((v) => [v.type, v.value]));
  return text
    .replaceAll('{{date}}', [p.year, p.month, p.day].join('-'))
    .replaceAll('{{time}}', [p.hour, p.minute].join(':'))
    .replaceAll('{{weekday}}', p.weekday!);
}

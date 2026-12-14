import {
  Webhook,
  Clock3,
  Globe,
  GitFork,
  Braces,
  MousePointer2,
  Mail,
  Database,
} from 'lucide-react';
export const icons = {
  Webhook: <Webhook color="#df3666" />,
  Sheets: (
    <svg viewBox="0 0 32 32">
      <path fill="#12a565" d="M5 1H20L27 8V31H5Z" />
      <path fill="#85deaf" d="M20 1V8H27Z" />
      <path fill="none" stroke="white" strokeWidth="1.5" d="M10 14H22V24H10ZM10 19H22M15 14V24" />
    </svg>
  ),
  Slack: (
    <svg viewBox="0 0 32 32">
      {['#36c5f0', '#2eb67d', '#ecb22e', '#e01e5a'].map((fill, i) => (
        <g key={fill} fill={fill} transform={'rotate(' + i * 90 + ' 16 16)'}>
          <rect x="1" y="9" width="14" height="6" rx="3" />
          <path d="M15 7H12a3 3 0 1 1 3-3Z" />
        </g>
      ))}
    </svg>
  ),
  Gmail: (
    <svg viewBox="0 0 32 32" fill="none" strokeWidth="6">
      <path stroke="#4285f4" d="M3 28V8" />
      <path stroke="#34a853" d="M29 28V8" />
      <path stroke="#ea4335" d="M3 8L16 18L29 8" />
      <path stroke="#c5221f" d="M3 6V12" />
      <path stroke="#fbbc04" d="M29 6V12" />
    </svg>
  ),
  Stripe: (
    <b
      style={{
        background: '#655bff',
        color: 'white',
        borderRadius: 7,
        width: 30,
        fontSize: 25,
        lineHeight: '28px',
        height: 30,
      }}
    >
      s
    </b>
  ),
  Notion: (
    <b
      style={{
        border: '2px solid',
        borderRadius: 4,
        width: 27,
        font: 'bold 23px Georgia',
        boxShadow: '-2px -2px',
      }}
    >
      N
    </b>
  ),
  Schedule: <Clock3 color="#ec8a19" />,
  HTTP: <Globe color="#3488f6" />,
  Condition: <GitFork color="#9153ed" />,
  Map: <Braces color="#08a58d" />,
  Manual: <MousePointer2 color="#754cee" />,
  Email: <Mail color="#db526f" />,
  Database: <Database color="#2276d8" />,
};
export type Step = keyof typeof icons;
export const choices = Object.keys(icons) as Step[];
export function Flow({ steps }: { steps: Step[] }) {
  return (
    <span className="flow">
      {steps.slice(0, 3).map((s, i) => (
        <span className="node" key={i} title={s} aria-label={s}>
          {icons[s]}
        </span>
      ))}
    </span>
  );
}
export type Draft = {
  id: string;
  name: string;
  steps: Step[];
  graph?: import('./graph').Graph;
  star: boolean;
  time: number;
  trash?: boolean;
  color: number;
};
export const examples: [string, Step[]][] = [
  ['Lead capture', ['Webhook', 'Sheets', 'Slack']],
  ['Daily email digest', ['Schedule', 'Map', 'Gmail']],
  ['Payment notifications', ['Stripe', 'Condition', 'Slack']],
  ['Sync customer data', ['HTTP', 'Map', 'Database']],
  ['Save emails to Notion', ['Gmail', 'Notion']],
  ['Weekly sales report', ['Schedule', 'Sheets', 'Gmail']],
];
export function initial(): Draft[] {
  return examples.map(([name, steps], i) => ({
    name,
    steps,
    id: String(i),
    color: i,
    star: i === 0 || i === 2,
    time: Date.now() - [2, 48, 180, 1440, 2880, 5760][i]! * 60000,
  }));
}

import '@fontsource-variable/inter/index.css';
import './style.css';
export const metadata = {
  title: 'Relay · Workflow studio',
  description: 'Build and organize local workflow drafts.',
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

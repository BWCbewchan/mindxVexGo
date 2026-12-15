import Guide from './guide';
import styles from './blocky.module.css';

export const metadata = {title: 'RoboCode · Lập trình và mô phỏng 3D · mindX'};

export default async function BlockyPage({searchParams}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = new URLSearchParams();
  const params = await searchParams;
  for (const key of ['project', 'platform', 'source', 'challenge']) {
    const value = params[key];
    if (typeof value === 'string') query.set(key, value);
  }
  return <main className={styles.page}>
    <Guide/>
    <iframe className={styles.frame} src={'/blocky/index.html'+(query.size?'?'+query:'')}
      title="RoboCode · Lập trình và mô phỏng robot 3D" allow="fullscreen; clipboard-write"/>
  </main>;
}

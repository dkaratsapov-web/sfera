import fs from 'fs';
import path from 'path';

export const metadata = {
  title: 'Статьи о проектировании и получении РНС — СФЕРА',
  description: 'Полезные статьи о проектировании коммерческой недвижимости и получении разрешения на строительство (РНС): инструкции по РНС, состав проектной документации, анализ участка, типы объектов, сопровождение строительства.',
  keywords: 'разрешение на строительство, получение РНС, проектирование коммерческой недвижимости, проектная документация, анализ земельного участка, типы коммерческих объектов, сопровождение строительства',
  alternates: { canonical: '/articles/' },
  openGraph: { type: 'website', locale: 'ru_RU', url: '/articles/', title: 'Статьи о проектировании и получении РНС — СФЕРА', description: 'Инструкции по РНС, состав документации, анализ участка, типы объектов, сопровождение строительства.' }
};

export default function Articles() {
  const html = fs.readFileSync(path.join(process.cwd(), 'content', 'articles.html'), 'utf8');
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

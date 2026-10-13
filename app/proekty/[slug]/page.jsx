import { getCasePages, getCaseBySlug, caseSlug, caseMeta, renderCasePage } from '../../../lib/casePage';

export function generateStaticParams() {
  return getCasePages().map((c) => ({ slug: caseSlug(c) }));
}

export function generateMetadata({ params }) {
  return caseMeta(getCaseBySlug(params.slug));
}

export default function CasePage({ params }) {
  return <div dangerouslySetInnerHTML={{ __html: renderCasePage(getCaseBySlug(params.slug)) }} />;
}

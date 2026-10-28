import { geoProjectMeta, renderGeoProjectPage, getGeoPage } from '../../../lib/geoProjectPage';

const cfg = getGeoPage('v-odintsovskom-okruge');

export const metadata = geoProjectMeta(cfg);

export default function Page() {
  return <div dangerouslySetInnerHTML={{ __html: renderGeoProjectPage(cfg) }} />;
}

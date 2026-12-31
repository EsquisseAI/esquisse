import type { VideoModel } from './video-models'

const paths = {
  Wan:'M2 6l4.8 12L12 6l5.2 12L22 6M6 4l1.5 4M16.5 8 18 4',
  Horizon:'M2 15h20M5 12a7 7 0 0 1 14 0M6 19h12',
  Atlas:'M3 19 10 5l3 6 2-4 6 12H3Z M9 19l4-8',
  Nova:'M12 2c1 7 3 9 10 10-7 1-9 3-10 10-1-7-3-9-10-10 7-1 9-3 10-10Z',
}
export function SeriesMark({series}: {series:VideoModel['series']}) {
  return <span className="vc-series-mark" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
      <path d={paths[series]}/></svg></span>
}

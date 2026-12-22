import { formatDurationLong } from '../../utils/activity';
import { t } from '../../i18n';

/** «Залишилось 5 хв» або «Крос триває вже 5 хв» */
export default function TimeLine({ activity, elapsed, kind }) {
  if (activity.duration_seconds) {
    return t('Залишилось {time}.', {
      time: formatDurationLong(Math.max(0, activity.duration_seconds * 1000 - elapsed)),
    });
  }
  return t('{kind} триває вже {time}.', { kind, time: formatDurationLong(elapsed) });
}

import { useState } from 'react';
import { STEPS } from '../../pages/Home/hooks/useCreateFlow';
import { DEFAULT_OPTIONS, optionsToBody, validateOptions } from '../../lib/activityOptions';
import { activityLabel, hasCheckpoints } from '../../lib/activities';
import { t } from '../../i18n';
import useCreateRequest from '../ActivityForms/useCreateRequest';
import AboutZoneStep from './AboutZoneStep';
import PlaceStep from './PlaceStep';
import WhenStep from './WhenStep';
import WhoStep from './WhoStep';
import styles from './CreateFlow.module.css';

const INVITE_LIMIT = 8;
const SUBMIT_LABEL = {
  gathering: 'Зібратися', cross: 'Створити крос', quest: 'Почати квест', zone: 'Створити зону', hunt: 'Почати полювання',
};
// на якому кроці показати помилку поля
const FIELD_STEP = {
  location: 'place', checkpoints: 'place', radius: 'place',
  when: 'when', duration: 'when',
  participants: 'who',
};

// скільки триває, якщо не міняти: полювання — це прогулянка, а не забіг
const DEFAULT_MINUTES = { cross: 20, quest: 15, hunt: 60 };
// місце буває більшим за точку на карті, тож зараховуємо здалеку
const PLACE_RADIUS_M = 60;
const POINT_RADIUS_M = 30;

const EMPTY_ZONE = { title: '', schedule: '', description: '', friendsOnly: false };

/**
 * Створення активності за кілька дотиків: місце — на головній карті, потім час,
 * потім люди. Решта — під «Додатково» на останньому кроці.
 */
export default function CreateFlow({ draft, flow, position, nearbyUsers, onLocate, onCreated }) {
  const { type, kind, step, points, names, radius } = draft;
  const many = hasCheckpoints(type);
  const label = activityLabel({ category: type, kind });
  const steps = STEPS[type];
  const current = steps[step];
  const isLast = step === steps.length - 1;

  const request = useCreateRequest(onCreated);
  const { errors, setErrors, setError } = request;
  const [options, setOptions] = useState({ ...DEFAULT_OPTIONS, isOpen: draft.open });
  const [selected, setSelected] = useState([]);
  // null — без обмеження часу (крос і полювання)
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES[type] ?? 15);
  const [zone, setZone] = useState({ ...EMPTY_ZONE, title: names[0] || '' });

  const start = points[0] || position;

  const validators = {
    place: () => {
      if (many) {
        if (points.length >= 2) return {};
        return {
          checkpoints: type === 'hunt'
            ? t('Обери щонайменше два місця.')
            : t('Потрібно мінімум 2 чекпоінти — торкнись карти.'),
        };
      }
      return points.length ? {} : { location: t('Постав мітку на карті.') };
    },
    when: () => validateOptions(options, t),
    who: () => {
      const limit = options.isOpen ? options.maxParticipants : INVITE_LIMIT;
      if (!start) return { participants: t('Спершу дозволь геопозицію — квест починається там, де ти.') };
      if (selected.length === 0 && !options.isOpen) {
        return { participants: t('Обери хоча б одного учасника або зроби активність відкритою.') };
      }
      return selected.length > limit
        ? { participants: t('Запрошених більше, ніж місць ({n}).', { n: limit }) }
        : {};
    },
    about: () => (zone.title.trim() ? {} : { title: t('Введіть назву зони.') }),
  };

  const buildBody = () => {
    const place = { category: type, latitude: start[0], longitude: start[1] };
    if (type === 'zone') {
      return {
        ...place,
        title: zone.title.trim(),
        description: zone.description.trim(),
        schedule: zone.schedule.trim(),
        geofence_radius_m: radius,
        is_friends_only: zone.friendsOnly,
      };
    }
    const common = optionsToBody(options, t(label));
    return {
      ...common,
      ...place,
      ...(type === 'gathering' ? { kind, place_name: common.place_name || (names[0] || '').slice(0, 120) } : {}),
      participant_ids: selected,
      ...(type === 'quest' ? {} : { geofence_radius_m: 50 }),
      ...(type !== 'gathering' && minutes ? { duration_seconds: minutes * 60 } : {}),
      ...(many ? {
        checkpoints_data: points.map(([latitude, longitude], i) => ({
          latitude,
          longitude,
          radius_m: names[i] ? PLACE_RADIUS_M : POINT_RADIUS_M,
          order: i + 1,
          name: (names[i] || '').slice(0, 120),
        })),
      } : {}),
    };
  };

  const next = async (e) => {
    e.preventDefault();
    if (!isLast) {
      const found = validators[current]();
      setErrors(found);
      if (Object.keys(found).length === 0) flow.goTo(step + 1);
      return;
    }
    // перевіряємо всі кроки: до попередніх могли повернутися й щось прибрати
    const found = await request.submit(
      () => Object.assign({}, ...steps.map((name) => validators[name]())),
      buildBody,
    );
    const target = steps.findIndex((name) => Object.keys(found).some((field) => FIELD_STEP[field] === name));
    if (target >= 0 && target !== step) flow.goTo(target);
  };

  const toggle = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setError('participants', undefined);
  };

  return (
    <form className={styles.flow} onSubmit={next} noValidate style={{ '--tone': `var(--pin-${type})` }}>
      <div className={styles.step} key={current}>
        {current === 'place' && (
          <PlaceStep
            type={type}
            kind={kind}
            points={points}
            names={names}
            position={position}
            onAdd={flow.addPoint}
            onPlaces={flow.setPlaces}
            radius={radius}
            onRadius={flow.setRadius}
            onRemove={flow.removePoint}
            onLocate={onLocate}
            error={points.length >= (many ? 2 : 1) ? errors.radius : errors.checkpoints || errors.location}
          />
        )}
        {current === 'when' && (
          <WhenStep
            type={type}
            options={options}
            onChange={setOptions}
            minutes={minutes}
            onMinutes={setMinutes}
            weatherAt={start}
            errors={errors}
          />
        )}
        {current === 'who' && (
          <WhoStep
            type={type}
            label={label}
            placeName={names[0]}
            options={options}
            onChange={setOptions}
            nearbyUsers={nearbyUsers}
            selected={selected}
            onToggle={toggle}
            errors={errors}
          />
        )}
        {current === 'about' && <AboutZoneStep value={zone} onChange={setZone} errors={errors} />}
      </div>

      {request.serverError && <div className={styles.serverError} role="alert">{request.serverError}</div>}

      <div className={styles.footer}>
        <div className={styles.dots} aria-hidden="true">
          {steps.map((name, i) => <span key={name} className={i <= step ? styles.dotOn : styles.dot} />)}
        </div>
        <button type="submit" className={styles.next} disabled={request.submitting}>
          {request.submitting ? t('Створюємо…') : isLast ? t(SUBMIT_LABEL[type]) : t('Далі')}
        </button>
      </div>
    </form>
  );
}

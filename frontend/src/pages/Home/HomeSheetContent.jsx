import CreateFlow from '../../components/CreateFlow/CreateFlow';
import NearbyUsersList from '../../components/NearbyUsersList/NearbyUsersList';
import OngoingActivityPanel from '../../components/OngoingActivityPanel/OngoingActivityPanel';
import OpenActivityPanel from '../../components/OpenActivityPanel/OpenActivityPanel';
import PlacePanel from '../../components/PlacePanel/PlacePanel';
import PlaceSearch from '../../components/PlaceSearch/PlaceSearch';
import StartPicker from '../../components/StartPicker/StartPicker';
import ZonePanel from '../../components/ZonePanel/ZonePanel';

/**
 * Що показує шторка: створення, вибір «Що почнемо?», пошук місць, обране місце, обрану відкриту активність,
 * поточну активність, ігрову зону або — за замовчуванням — людей поруч.
 */
export default function HomeSheetContent({
  createProps,
  onPick,
  onFindPlace,
  searchProps,
  placeProps,
  selectedOpen,
  openProps,
  ongoingActivity,
  ongoingProps,
  selectedZone,
  zoneProps,
  nearbyProps,
}) {
  if (createProps.draft) return <CreateFlow key={createProps.draft.type} {...createProps} />;
  if (onPick) return <StartPicker onPick={onPick} onFindPlace={onFindPlace} />;
  if (searchProps) return <PlaceSearch {...searchProps} />;
  if (placeProps) return <PlacePanel key={placeProps.place.id} {...placeProps} />;
  if (selectedOpen) return <OpenActivityPanel key={selectedOpen.id} activity={selectedOpen} {...openProps} />;
  if (ongoingActivity) return <OngoingActivityPanel ongoingActivity={ongoingActivity} {...ongoingProps} />;
  if (selectedZone) return <ZonePanel selectedZone={selectedZone} {...zoneProps} />;
  return <NearbyUsersList {...nearbyProps} />;
}

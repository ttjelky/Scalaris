import CreateFlow from '../../components/CreateFlow/CreateFlow';
import NearbyUsersList from '../../components/NearbyUsersList/NearbyUsersList';
import OngoingActivityPanel from '../../components/OngoingActivityPanel/OngoingActivityPanel';
import OpenActivityPanel from '../../components/OpenActivityPanel/OpenActivityPanel';
import StartPicker from '../../components/StartPicker/StartPicker';
import ZonePanel from '../../components/ZonePanel/ZonePanel';

/**
 * Що показує шторка: створення, вибір «Що почнемо?», обрану відкриту активність,
 * поточну активність, ігрову зону або — за замовчуванням — людей поруч.
 */
export default function HomeSheetContent({
  createProps,
  onPick,
  selectedOpen,
  openProps,
  ongoingActivity,
  ongoingProps,
  selectedZone,
  zoneProps,
  nearbyProps,
}) {
  if (createProps.draft) return <CreateFlow key={createProps.draft.type} {...createProps} />;
  if (onPick) return <StartPicker onPick={onPick} />;
  if (selectedOpen) return <OpenActivityPanel key={selectedOpen.id} activity={selectedOpen} {...openProps} />;
  if (ongoingActivity) return <OngoingActivityPanel ongoingActivity={ongoingActivity} {...ongoingProps} />;
  if (selectedZone) return <ZonePanel selectedZone={selectedZone} {...zoneProps} />;
  return <NearbyUsersList {...nearbyProps} />;
}

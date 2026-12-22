import { useNavigate, useParams } from 'react-router-dom';
import FriendActionButton from '../../components/FriendActionButton/FriendActionButton';
import FriendsList from '../../components/FriendsList/FriendsList';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../i18n';
import BlockAction from './BlockAction';
import FriendSuggestions from './FriendSuggestions';
import useDiscordLink from './hooks/useDiscordLink';
import useProfile from './hooks/useProfile';
import useProfileEditor from './hooks/useProfileEditor';
import LogoutSection from './LogoutSection';
import styles from './Profile.module.css';
import ProfileAvatarSection from './ProfileAvatarSection';
import ProfileBioText from './ProfileBioText';
import ProfileEditForm from './ProfileEditForm';
import ProfileErrorScreen from './ProfileErrorScreen';
import ProfileLoadingScreen from './ProfileLoadingScreen';
import ProfilePhoneRow from './ProfilePhoneRow';
import ProfileStats from './ProfileStats';
import ProfileTopbar from './ProfileTopbar';
import SocialLinksSection from './SocialLinksSection';

/** Мій профіль — друзі, Discord, вихід. */
function OwnSections({ profile, discord }) {
  return (
    <>
      <SocialLinksSection
        discordUsername={profile.discord_username}
        socialError={discord.error}
        discordUnlinking={discord.unlinking}
        onConnectDiscord={discord.connect}
        onDisconnectDiscord={discord.disconnect}
      />
      <FriendsList />
      <FriendSuggestions />
      <LogoutSection />
    </>
  );
}

/** Чужий профіль — дружба, блокування, скарга. */
function OtherSections({ profile, onBlockChange }) {
  return (
    <>
      {!profile.is_blocked && (
        <FriendActionButton
          key={profile.id}
          userId={profile.id}
          friendshipStatus={profile.friendship_status}
          friendRequestId={profile.friend_request_id}
        />
      )}
      <BlockAction
        userId={profile.id}
        username={profile.username}
        blocked={Boolean(profile.is_blocked)}
        onChange={onBlockChange}
      />
    </>
  );
}

export default function Profile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  // посилання на самого себе (/profile/<мій id>) — це теж мій профіль
  const isOwn = !id || Number(id) === user?.id;

  const { profile, setProfile, loading, error } = useProfile(isOwn ? null : id);
  const update = (fields) => {
    setProfile((prev) => ({ ...prev, ...fields }));
    updateUser(fields);
  };
  const editor = useProfileEditor({ profile, onSaved: update });
  const discord = useDiscordLink({ onUnlinked: () => update({ discord_username: '' }) });

  if (loading) return <ProfileLoadingScreen />;
  if (error || !profile) {
    return <ProfileErrorScreen message={error || t('Користувача не знайдено.')} onBack={() => navigate(-1)} />;
  }

  return (
    <div className={styles.screen}>
      <div className="blobs" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      <ProfileTopbar />

      <div className={styles.content}>
        <ProfileAvatarSection
          profile={profile}
          isOwnProfile={isOwn}
          editing={editor.editing}
          onStartEdit={editor.start}
          avatar={editor.preview || profile.avatar}
          onAvatarChange={editor.pickAvatar}
        />

        {editor.editing ? (
          <ProfileEditForm editor={editor} />
        ) : (
          <>
            <ProfileBioText bio={profile.bio} isOwnProfile={isOwn} />
            {(profile.phone || isOwn) && (
              <ProfilePhoneRow phone={profile.phone} isOwnProfile={isOwn} onAddClick={editor.start} />
            )}
            <ProfileStats userId={profile.id} isOwn={isOwn} />
            {isOwn
              ? <OwnSections profile={profile} discord={discord} />
              : <OtherSections profile={profile} onBlockChange={(blocked) => setProfile((p) => ({ ...p, is_blocked: blocked }))} />}
          </>
        )}
      </div>
    </div>
  );
}

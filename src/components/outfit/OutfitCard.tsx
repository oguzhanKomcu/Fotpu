import React, { memo, useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Share,
  StyleSheet,
  Animated,
} from 'react-native';
import { ExtendedPostDto, MOCK_CURRENT_USER } from '@/services/mock/testData';
import { normalizeRating, getRatingTier } from '@/utils/rating';
import { feedAspectRatio } from '@/services/media/mediaRules';
import { FeedVideo } from '../media/FeedVideo';
import { FotpuImage } from '../common/FotpuImage';
import { ImageViewerModal } from '../common/ImageViewerModal';
import { useTranslation } from '@/store/languageStore';
import { useAuthStore } from '@/store/authStore';
import Svg, { Path } from 'react-native-svg';
import { StarIcon, PencilIcon, CheckIcon } from '@/components/common/Icons';
// Çekirdekteki pano modülü (react-native'in Clipboard getter'ı kullanımdan kalkma uyarısı basar; doğrudan modülü alıyoruz)
import RNClipboard, { type ClipboardStatic } from 'react-native/Libraries/Components/Clipboard/Clipboard';
import { PostOptionsSheet } from './PostOptionsSheet';
import { useOutfitStore } from '@/store/outfitStore';
import { alertService } from '@/store/alertStore';
import { ReportReason } from '@/types/post';

interface OutfitCardProps {
  outfit: ExtendedPostDto;
  onLikePress?: (id: string) => void;
  onSavePress?: (id: string) => void;
  onRatePress: (outfit: ExtendedPostDto) => void;
  onCommentsPress: (id: string) => void;
  onUserPress?: (userId: string, username?: string) => void;
  showFollowButton?: boolean;

  isFollowing?: boolean;
  onFollowPress?: (userId: string) => void;
  onImagePress?: (imageUrl: string) => void;
  /** Kart ekranda görünür mü (video otomatik oynatma) */
  isActive?: boolean;
  /** Gönderi silindikten sonra (ör. detay ekranında geri dönmek için) */
  onDeleted?: (id: string) => void;
}

export const OutfitCard = memo<OutfitCardProps>(({
  outfit,
  onLikePress,
  onSavePress,
  onRatePress,
  onCommentsPress,
  onUserPress,
  showFollowButton = false,
  isFollowing = false,
  onFollowPress,
  onImagePress,
  isActive = false,
  onDeleted,
}) => {
  const { t } = useTranslation();
  const currentUser = useAuthStore((s) => s.user);
  const myAvatar =
    currentUser?.profilePictureUrl ||
    (currentUser as any)?.avatarUrl ||
    MOCK_CURRENT_USER.avatarUrl;
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastIcon, setToastIcon] = useState<'bookmark' | 'check'>('bookmark');
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const deletePost = useOutfitStore((s) => s.deletePost);
  const reportPost = useOutfitStore((s) => s.reportPost);
  const updatePostDescription = useOutfitStore((s) => s.updatePostDescription);
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTranslateY = useRef(new Animated.Value(8)).current;
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleShare = async () => {
    try {
      await Share.share({
        message: outfit.username
          ? t('postOptions.shareMessage', { username: outfit.username, link: postLink })
          : t('postOptions.shareMessageAnon', { link: postLink }),
      });
    } catch (error) {
      console.error('Share error:', error);
    }
  };

  const postLink = `https://fotpu.app/outfit/${outfit.id}`;

  const showToast = (message: string, icon: 'bookmark' | 'check') => {
    setToastMessage(message);
    setToastIcon(icon);

    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }

    toastOpacity.setValue(0);
    toastTranslateY.setValue(8);

    Animated.parallel([
      Animated.timing(toastOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(toastTranslateY, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();

    toastTimeoutRef.current = setTimeout(() => {
      Animated.parallel([
        Animated.timing(toastOpacity, {
          toValue: 0,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(toastTranslateY, {
          toValue: -6,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setToastMessage(null);
      });
    }, 1500);
  };

  const handleSavePress = () => {
    const willBeSaved = !outfit.isSaved;
    onSavePress?.(outfit.id);
    if (willBeSaved) {
      showToast(t('common.savedSuccess'), 'bookmark');
    }
  };

  const handleOption = (option: 'delete' | 'copyLink' | 'share') => {
    setIsOptionsOpen(false);
    if (option === 'copyLink') {
      (RNClipboard as unknown as ClipboardStatic).setString(postLink);
      showToast(t('postOptions.linkCopied'), 'check');
      return;
    }
    if (option === 'share') {
      // Menü kapanma animasyonu bitsin, paylaşım penceresi üstüne açılsın
      setTimeout(handleShare, 250);
      return;
    }
    setTimeout(() => {
      alertService.confirm({
        type: 'error',
        title: t('postOptions.deleteConfirmTitle'),
        message: t('postOptions.deleteConfirmMessage'),
        confirmText: t('postOptions.deleteConfirmButton'),
        cancelText: t('common.cancel'),
        onConfirm: async () => {
          try {
            await deletePost(outfit.id);
            onDeleted?.(outfit.id);
          } catch {
            alertService.error(t('postOptions.deleteError'));
          }
        },
      });
    }, 250);
  };

  // Hata olursa fırlatır; menü açık kalır ve hatayı kendi içinde gösterir
  const handleSaveDescription = (description: string) => updatePostDescription(outfit.id, description);

  // Gönderi şikayet edenin ekranından kalkar; kart kaybolacağı için onay genel bildirimle gösterilir
  const handleReport = async (reason: ReportReason) => {
    await reportPost(outfit.id, reason);
    alertService.success(t('postOptions.reported'));
    onDeleted?.(outfit.id);
  };

  const commentsCount = outfit.commentsCount || (outfit.comments?.length || 0);
  const ratingScore = normalizeRating(outfit.averageRating);
  const ratingsCount = outfit.totalVotes || 0;
  const isOwnPost = Boolean(outfit.isOwner || (currentUser?.id && currentUser.id === outfit.userId));
  const myTier = outfit.userRating ? getRatingTier(outfit.userRating) : null;
  const avgTier = ratingsCount > 0 ? getRatingTier(ratingScore) : null;
  const mediaAspect = feedAspectRatio(outfit.width, outfit.height);
  const formatScore = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

  return (
    <View style={styles.card}>
      {/* Header: Avatar + Username + Follow Button + More dots */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => onUserPress?.(outfit.userId, outfit.username)}
          style={styles.userInfoBtn}
        >
          <View style={styles.avatarWrapper}>
            <FotpuImage
              uri={outfit.userAvatarUrl}
              style={styles.avatarImage}
            />
          </View>
          <Text style={styles.usernameText}>
            {outfit.username || t('common.user')}
          </Text>

        </TouchableOpacity>

        <View style={styles.headerRight}>
          {showFollowButton && (
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => onFollowPress?.(outfit.userId)}
              style={[
                styles.followBtn,
                isFollowing ? styles.followingBtn : styles.notFollowingBtn,
              ]}
            >
              <Text
                style={[
                  styles.followBtnText,
                  isFollowing ? styles.followingBtnText : styles.notFollowingBtnText,
                ]}
              >
                {isFollowing ? t('common.following') : t('common.follow')}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity activeOpacity={0.6} style={styles.moreBtn} hitSlop={10} onPress={() => setIsOptionsOpen(true)}>
            <Text style={styles.moreDots}>•••</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Image with Floating Toast */}
      <TouchableOpacity
        activeOpacity={0.95}
        disabled={outfit.isVideo}
        onPress={() => {
          setIsImageViewerOpen(true);
          onImagePress?.(outfit.mediaUrl || outfit.thumbnailUrl || '');
        }}
        style={[styles.imageWrapper, { aspectRatio: mediaAspect }]}
      >
        {outfit.isVideo && outfit.mediaUrl ? (
          <FeedVideo
            uri={outfit.mediaUrl}
            posterUri={outfit.thumbnailUrl}
            placeholderColor={outfit.placeholderColor}
            durationSeconds={outfit.durationSeconds}
            isActive={isActive}
          />
        ) : (
          <FotpuImage
            uri={outfit.mediaUrl || outfit.thumbnailUrl}
            placeholderColor={outfit.placeholderColor}
            priority={isActive ? 'high' : 'normal'}
            style={styles.postImage}
          />
        )}
        {toastMessage ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.toastContainer,
              {
                opacity: toastOpacity,
                transform: [{ translateY: toastTranslateY }],
              },
            ]}
          >
            <View style={styles.toastPill}>
              {toastIcon === 'check' ? (
                <CheckIcon size={16} color="#FFFFFF" />
              ) : (
                <Svg width="16" height="16" viewBox="0 0 24 24" fill="#FFFFFF">
                  <Path
                    d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              )}
              <Text style={styles.toastText}>{toastMessage}</Text>
            </View>
          </Animated.View>
        ) : null}
      </TouchableOpacity>

      {/* Action Bar (Save, Comment, Share | RATING, Star Score) */}
      <View style={styles.actionBar}>
        {/* Left Icons */}
        <View style={styles.leftActions}>
          {/* Bookmark / Save */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleSavePress}
            style={styles.iconBtn}
          >
            <Svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill={outfit.isSaved ? '#6C4CF5' : 'none'}
            >
              <Path
                d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"
                stroke={outfit.isSaved ? '#6C4CF5' : '#111827'}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </TouchableOpacity>

          {/* Comment */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => onCommentsPress(outfit.id)}
            style={styles.iconBtn}
          >
            <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <Path
                d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"
                stroke="#111827"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </TouchableOpacity>

          {/* Share / Paper Plane */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleShare}
            style={styles.iconBtn}
          >
            <Svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <Path
                d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"
                stroke="#111827"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </TouchableOpacity>
        </View>

        {/* Right Actions: RATING Button & Star Score */}
        <View style={styles.rightActions}>
          {/* Kural: kendi kombinine puan verilmez — sahibi sadece sonucu görür */}
          {!isOwnPost ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => onRatePress(outfit)}
              style={[
                styles.ratingPill,
                myTier ? { backgroundColor: myTier.color, borderColor: myTier.color } : styles.ratingPillDefault,
              ]}
            >
              {myTier && outfit.userRating != null ? null : <StarIcon size={13} color="#6C4CF5" filled={false} strokeWidth={2.2} />}
              <Text
                style={[
                  styles.ratingPillText,
                  myTier ? styles.ratingPillTextRated : styles.ratingPillTextDefault,
                ]}
              >
                {/* Puan verilmediyse davet, verildiyse kendi puanı + düzenle işareti (dokununca güncellenir) */}
                {myTier && outfit.userRating != null
                  ? t('discover.yourRatingShort', { score: formatScore(outfit.userRating) })
                  : t('discover.rateButtonText')}
              </Text>
              {myTier && outfit.userRating != null ? <PencilIcon size={12} color="#FFFFFF" /> : null}
            </TouchableOpacity>
          ) : null}

          {avgTier ? (
            <TouchableOpacity activeOpacity={0.8} onPress={() => onRatePress(outfit)} style={styles.starScoreBox}>
              <StarIcon size={16} color={avgTier.color} />
              <Text style={styles.starScoreNumber}>{ratingScore.toFixed(1)}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Ratings Count */}
      <Text style={styles.ratingsCountText}>
        {ratingsCount === 0
          ? (isOwnPost ? t('discover.noRatingsYet') : t('discover.firstToRate'))
          : !isOwnPost && outfit.userRating != null
            ? (ratingsCount === 1
                ? t('discover.onlyYouRated')
                : t('discover.youAndOthersRated', { count: ratingsCount - 1 }))
            : t('discover.peopleRated', { count: ratingsCount })}
      </Text>

      {/* Caption */}
      {outfit.description ? (
        <Text style={styles.captionText}>
          <Text style={styles.captionBody}>{outfit.description}</Text>
        </Text>
      ) : null}

      {/* View all comments link */}
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => onCommentsPress(outfit.id)}
        style={styles.viewCommentsBtn}
      >
        <Text style={styles.viewCommentsText}>
          {t('discover.viewAllComments', { count: commentsCount })}
        </Text>
      </TouchableOpacity>

      {/* Comment Snippets (Top 2) */}
      {outfit.topComments && outfit.topComments.length > 0 ? (
        <View style={styles.commentSnippets}>
          {outfit.topComments.map((tc, idx) => (
            <Text key={tc.commentId || idx} style={styles.snippetLine}>
              <Text
                style={styles.snippetUsername}
                onPress={() => onUserPress?.(tc.userId, tc.username)}
              >
                {tc.username}{' '}
              </Text>
              <Text style={styles.snippetBody}>{tc.content}</Text>
            </Text>
          ))}
        </View>
      ) : null}


      {/* Inline Quick Add Comment Bar */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => onCommentsPress(outfit.id)}
        style={styles.inlineCommentBar}
      >
        <View style={styles.inlineUserAvatar}>
          <FotpuImage
            uri={myAvatar}
            style={styles.inlineAvatarImg}
          />
        </View>
        <View style={styles.inlineInputFake}>
          <Text style={styles.inlineInputPlaceholder}>
            {t('discover.addCommentPlaceholder')}
          </Text>
        </View>
      </TouchableOpacity>

      {/* Fullscreen Zoomable Image Viewer Modal */}
      <ImageViewerModal
        visible={isImageViewerOpen}
        imageUrl={outfit.mediaUrl || outfit.thumbnailUrl || ''}
        onClose={() => setIsImageViewerOpen(false)}
      />

      <PostOptionsSheet
        visible={isOptionsOpen}
        isOwnPost={isOwnPost}
        description={outfit.description}
        onClose={() => setIsOptionsOpen(false)}
        onSelect={handleOption}
        onSaveDescription={handleSaveDescription}
        onReport={handleReport}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  userInfoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  followBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFollowingBtn: {
    backgroundColor: '#6C4CF5',
  },
  followingBtn: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  followBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  notFollowingBtnText: {
    color: '#FFFFFF',
  },
  followingBtnText: {
    color: '#4B5563',
  },
  avatarWrapper: {
    width: 38,
    height: 38,
    borderRadius: 19,
    overflow: 'hidden',
    backgroundColor: '#F3F4F6',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  usernameText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginLeft: 10,
  },
  moreBtn: {
    padding: 6,
  },
  moreDots: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: 1,
  },
  imageWrapper: {
    width: '100%',
    aspectRatio: 4 / 5,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#F3F4F6',
  },
  postImage: {
    width: '100%',
    height: '100%',
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 8,
  },
  leftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  iconBtn: {
    padding: 2,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ratingPill: {
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingPillDefault: {
    backgroundColor: '#EFEBFF',
  },
  ratingPillRated: {
    backgroundColor: '#EFEBFF',
    borderWidth: 1,
    borderColor: '#6C4CF5',
  },
  ratingPillText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  ratingPillTextDefault: {
    color: '#6C4CF5',
  },
  ratingPillTextRated: {
    color: '#FFFFFF',
  },
  starScoreBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  starIcon: {
    fontSize: 15,
    color: '#F4603F',
  },
  starScoreNumber: {
    fontSize: 14,
    fontWeight: '800',
    color: '#111827',
  },
  ratingsCountText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 6,
  },
  captionText: {
    fontSize: 13,
    lineHeight: 18,
    color: '#1F2937',
    marginBottom: 6,
  },
  captionUsername: {
    fontWeight: '700',
    color: '#111827',
  },
  captionBody: {
    color: '#1F2937',
  },
  viewCommentsBtn: {
    marginTop: 2,
    marginBottom: 6,
  },
  viewCommentsText: {
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '500',
  },
  commentSnippets: {
    marginBottom: 10,
    gap: 3,
  },
  snippetLine: {
    fontSize: 13,
    lineHeight: 18,
    color: '#1F2937',
  },
  snippetUsername: {
    fontWeight: '700',
    color: '#111827',
  },
  snippetBody: {
    color: '#1F2937',
  },
  inlineCommentBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  inlineUserAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#F3F4F6',
    marginRight: 10,
  },
  inlineAvatarImg: {
    width: '100%',
    height: '100%',
  },
  inlineInputFake: {
    flex: 1,
    height: 36,
    backgroundColor: '#F3F4F6',
    borderRadius: 18,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  inlineInputPlaceholder: {
    fontSize: 13,
    color: '#9CA3AF',
  },
  toastContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 99,
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(17, 24, 39, 0.78)',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});

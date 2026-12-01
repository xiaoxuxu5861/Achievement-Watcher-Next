import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Heart, ImagePlus, MessageSquare, Send, Tag, Trash2 } from 'lucide-react';
import { PlatformBadge, TrophyBadge } from '../components/Badges';
import { useToast } from '../context/ToastContext';
import {
  addCommunityComment,
  createCommunityPost,
  fetchCommunityPosts,
  fetchGames,
  toggleCommunityPostLike,
  uploadCommunityImage,
} from '../services/api';
import type { CommunityPost, GameItem, PostTag } from '../types';

const TAGS: Array<'全部' | PostTag> = ['全部', '白金晒单', '高难攻略', '高光时刻', '心得交流'];

export function CommunityPage() {
  const { notify } = useToast();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [games, setGames] = useState<GameItem[]>([]);
  const [activeTag, setActiveTag] = useState<'全部' | PostTag>('全部');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedGameId, setSelectedGameId] = useState('black-myth-wukong');
  const [postTag, setPostTag] = useState<PostTag>('白金晒单');
  const [postContent, setPostContent] = useState('');
  const [attachHighlight, setAttachHighlight] = useState(false);
  const [uploadedMedia, setUploadedMedia] = useState<{
    objectKey: string;
    previewUrl: string;
    fileName: string;
  } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = () => {
    setLoading(true);
    setLoadError('');
    Promise.all([fetchCommunityPosts(), fetchGames()])
      .then(([postList, gameList]) => {
        setPosts(postList);
        setGames(gameList);
        if (gameList.length > 0) setSelectedGameId(gameList[0].id);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : '加载社区动态失败';
        setLoadError(msg);
        notify(msg, 'error');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visiblePosts = activeTag === '全部' ? posts : posts.filter((p) => p.tag === activeTag);

  const handleSelectImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const res = await uploadCommunityImage(file);
      setUploadedMedia({
        objectKey: res.objectKey,
        previewUrl: res.previewUrl,
        fileName: file.name,
      });
      setAttachHighlight(false);
      notify(`图片「${file.name}」已就绪`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '图片上传失败', 'error');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCreatePost = async (e: FormEvent) => {
    e.preventDefault();
    if (!postContent.trim() || submitting) return;
    setSubmitting(true);
    try {
      const created = await createCommunityPost({
        gameId: selectedGameId,
        tag: postTag,
        content: postContent,
        attachHighlight,
        mediaObjectKey: uploadedMedia?.objectKey,
        mediaPreviewUrl: uploadedMedia?.previewUrl,
      });
      setPosts((prev) => [created, ...prev]);
      setPostContent('');
      setUploadedMedia(null);
      setAttachHighlight(false);
      setActiveTag('全部');
      notify('动态发布成功', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '发布动态失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLike = async (postId: string) => {
    try {
      const updated = await toggleCommunityPostLike(postId);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
    } catch (err) {
      notify(err instanceof Error ? err.message : '操作失败', 'error');
    }
  };

  const handleAddComment = async (postId: string) => {
    const text = (commentInputs[postId] || '').trim();
    if (!text) return;
    try {
      const comment = await addCommunityComment(postId, text);
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, comments: [...p.comments, comment] } : p)),
      );
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
      notify('评论已发表', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '评论发表失败', 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 pt-2 lg:grid-cols-3">
      {/* 左侧动态主列 */}
      <div className="space-y-4 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-aw-text">玩家社区动态</h1>
            <p className="text-xs text-aw-muted">晒出全平台白金成就、攻略心得与自动抓拍高光</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(tag)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  activeTag === tag
                    ? 'aw-sort-active border-aw-accent/45 text-aw-text font-semibold'
                    : 'border-aw-border/40 bg-aw-surface/55 text-aw-muted hover:text-aw-text'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* 发帖框（支持本地选图 / S4 预签名直传） */}
        <form onSubmit={handleCreatePost} className="aw-panel p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <select
              value={selectedGameId}
              onChange={(e) => setSelectedGameId(e.target.value)}
              className="aw-control h-8 px-2.5 text-xs"
            >
              {games.map((g) => (
                <option key={g.id} value={g.id} className="bg-[#192a40]">
                  关联游戏：{g.title} ({g.platform})
                </option>
              ))}
            </select>

            <select
              value={postTag}
              onChange={(e) => setPostTag(e.target.value as PostTag)}
              className="aw-control h-8 px-2.5 text-xs"
            >
              {(['白金晒单', '高难攻略', '高光时刻', '心得交流'] as PostTag[]).map((t) => (
                <option key={t} value={t} className="bg-[#192a40]">
                  #{t}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={3}
            value={postContent}
            onChange={(e) => setPostContent(e.target.value)}
            placeholder="分享刚刚解锁的稀有成就、避坑攻略或 4K HDR 截屏..."
            className="aw-input w-full resize-none p-3 text-xs sm:text-sm placeholder:text-aw-muted/80"
          />

          {/* 已选图片预览 */}
          {uploadedMedia && (
            <div className="relative inline-block overflow-hidden rounded-md border border-aw-border/50 bg-aw-sunken">
              <img
                src={uploadedMedia.previewUrl}
                alt={uploadedMedia.fileName}
                className="h-28 max-w-xs object-cover"
              />
              <button
                type="button"
                onClick={() => setUploadedMedia(null)}
                title="移除图片"
                className="absolute right-1.5 top-1.5 rounded bg-black/70 p-1 text-white hover:text-aw-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <div className="px-2 py-1 text-[10px] text-aw-muted truncate max-w-[260px]">
                {uploadedMedia.fileName}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleSelectImage}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingImage}
                onClick={() => fileInputRef.current?.click()}
                className="aw-toolbar-btn inline-flex h-8 items-center gap-1.5 px-2.5 text-xs text-aw-text"
              >
                <ImagePlus className="h-3.5 w-3.5 text-aw-accent" />
                {uploadingImage ? '上传中...' : '上传截图（S4 直传）'}
              </button>

              {!uploadedMedia && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-aw-muted hover:text-aw-text">
                  <input
                    type="checkbox"
                    checked={attachHighlight}
                    onChange={(e) => setAttachHighlight(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#6c91ff]"
                  />
                  <Camera className="h-3.5 w-3.5 text-aw-accent" />
                  附带默认高光卡
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={!postContent.trim() || submitting || uploadingImage}
              className="aw-sort-active inline-flex items-center gap-1.5 rounded-md border border-aw-accent/45 px-4 py-1.5 text-xs font-semibold text-aw-text hover:brightness-110 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? '发布中...' : '发布动态'}
            </button>
          </div>
        </form>

        {/* 动态流 */}
        {loading ? (
          <div className="aw-panel p-10 text-center text-xs text-aw-muted">正在加载社区动态...</div>
        ) : loadError ? (
          <div className="aw-panel p-10 text-center space-y-3">
            <p className="text-xs text-aw-danger">{loadError}</p>
            <button type="button" onClick={loadData} className="aw-control px-3.5 py-1.5 text-xs text-aw-accent">
              重新加载
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {visiblePosts.map((post) => {
              const expanded = Boolean(openComments[post.id]);
              return (
                <article key={post.id} className="aw-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full border border-aw-border/60 bg-aw-sunken text-xs font-bold text-aw-text">
                        {post.avatarText}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-aw-text">{post.author}</span>
                          <span className="rounded bg-aw-sunken/80 px-1.5 py-0.5 text-[10px] text-aw-muted">
                            {post.authorTitle}
                          </span>
                        </div>
                        <div className="text-[11px] text-aw-muted">{post.createdAt}</div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded border border-aw-border/50 bg-aw-sunken/70 px-2 py-0.5 text-[11px] text-aw-accent">
                      <Tag className="h-3 w-3" />
                      {post.tag}
                    </span>
                  </div>

                  {/* 关联游戏与成就条 */}
                  <div className="flex flex-wrap items-center gap-2 rounded-md border border-aw-border/35 bg-aw-sunken/65 px-3 py-1.5 text-xs">
                    <PlatformBadge platform={post.platform} iconOnly />
                    <Link to={`/games/${post.gameId}`} className="font-semibold text-aw-text hover:text-aw-accent">
                      {post.gameTitle}
                    </Link>
                    {post.achievementBadge && (
                      <>
                        <span className="text-aw-border">|</span>
                        <span className="text-aw-muted">{post.achievementBadge.title}</span>
                        <TrophyBadge
                          tier={post.achievementBadge.tier}
                          rarity={post.achievementBadge.rarity}
                          compact
                        />
                      </>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm leading-relaxed text-aw-text">{post.content}</p>

                  {post.mediaPreviewUrl && (
                    <div className="overflow-hidden rounded-md border border-aw-border/35">
                      <img
                        src={post.mediaPreviewUrl}
                        alt={post.gameTitle}
                        className="w-full max-h-72 object-cover"
                      />
                    </div>
                  )}

                  <div className="flex items-center gap-4 border-t border-aw-border/30 pt-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => handleToggleLike(post.id)}
                      className={`inline-flex items-center gap-1.5 tabular-nums ${
                        post.likedByMe ? 'text-aw-danger font-semibold' : 'text-aw-muted hover:text-aw-text'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${post.likedByMe ? 'fill-current' : ''}`} />
                      {post.likes}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                      }
                      className="inline-flex items-center gap-1.5 text-aw-muted hover:text-aw-text tabular-nums"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      {post.comments.length} 条评论
                    </button>
                  </div>

                  {expanded && (
                    <div className="space-y-2.5 rounded-md border border-aw-border/35 bg-aw-sunken/70 p-3">
                      {post.comments.length === 0 ? (
                        <p className="text-xs text-aw-muted">还没有评论，来写第一条吧。</p>
                      ) : (
                        post.comments.map((c) => (
                          <div key={c.id} className="flex gap-2 text-xs">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-aw-surface text-[10px] font-bold">
                              {c.avatarText}
                            </span>
                            <div className="flex-1">
                              <span className="font-semibold text-aw-text">{c.author}</span>
                              <span className="ml-2 text-[11px] text-aw-muted">{c.createdAt}</span>
                              <p className="mt-0.5 text-aw-muted">{c.content}</p>
                            </div>
                          </div>
                        ))
                      )}
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={commentInputs[post.id] || ''}
                          onChange={(e) =>
                            setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddComment(post.id);
                            }
                          }}
                          placeholder="输入评论内容..."
                          className="aw-input h-8 flex-1 px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddComment(post.id)}
                          className="aw-control h-8 px-3 text-xs font-medium text-aw-accent"
                        >
                          回复
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* 右侧边栏 */}
      <aside className="space-y-4">
        <div className="aw-panel p-4 space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-aw-muted">本周热门游戏</h2>
          <div className="space-y-2">
            {games.slice(0, 5).map((g, idx) => (
              <Link
                key={g.id}
                to={`/games/${g.id}`}
                className="flex items-center justify-between rounded-md border border-aw-border/30 bg-aw-surface/55 px-3 py-2 text-xs hover:bg-aw-elevated transition-colors"
              >
                <span className="truncate font-medium text-aw-text">
                  <span className="mr-2 text-aw-accent tabular-nums">{idx + 1}.</span>
                  {g.title}
                </span>
                <span className="text-aw-muted tabular-nums">{g.completionRate}%</span>
              </Link>
            ))}
          </div>
        </div>

        <div className="aw-panel p-4 space-y-2 text-xs text-aw-muted leading-relaxed">
          <h2 className="font-bold text-aw-text">双桶分层存储机制</h2>
          <p>
            你私人的全量 4K 截图与录屏仅保存在你自己在「设置」中绑定的 S3 私有桶内；只有主动在此处发帖公开分享时，精选图片才会被复制到平台分享桶展示，既省平台空间又保护个人隐私与流量额度。
          </p>
        </div>
      </aside>
    </div>
  );
}

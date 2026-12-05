import MemberBadgeAvatar from '../../components/MemberBadgeAvatar';
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import LxEmptyState from '../../components/LxEmptyState';
import { Spin } from 'antd';
import { useAppSelector } from '../../core/redux/hooks';
import { messageService, ConversationInfo, ChatMessage } from '../../services/api/message.service';
import { getFileUrl } from '../../environment';
import { prepareShopImage } from '../../components/boutique/shopImage';
import wsService from '../../services/websocket/websocketService';
import BadgeAvatar from '../../components/BadgeAvatar';
import { getBadgeFromRole } from '../../config/badges';

// ─── helpers ──────────────────────────────────────────────────────────────────

const avatar = (url?: string | null) =>
  getFileUrl(url) ?? `${process.env.PUBLIC_URL}/assets/img/user/user-02.jpg`;

const formatTime = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (diffDays === 0) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { day: '2-digit', month: 'short' });
};

const formatFullTime = (iso?: string | null) => {
  if (!iso) return '';
  return new Date(iso).toLocaleString([], {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
};

// ─── interfaces ───────────────────────────────────────────────────────────────

interface ChatPageProps {
  /** Optional sidebar injected by the parent page. Pass null to use full width. */
  sidebar?: React.ReactNode;
  /** ProfileCard component — accepted but rendered by parent; kept for API compat */
  profileCard: React.ReactNode;
  /**
   * Optional: pre-open a conversation with this participant on mount.
   * Used by the instructor page when navigating from a student profile
   * (e.g. /instructor/messages?studentId=xxx&studentName=John)
   */
  initialParticipantId?: string;
  initialParticipantName?: string;
}

// ─── component ────────────────────────────────────────────────────────────────

const ChatPage: React.FC<ChatPageProps> = ({
  sidebar = null,
  initialParticipantId,
  initialParticipantName,
}) => {
  const { t } = useTranslation()
  const currentUser = useAppSelector((s) => s.auth.user);

  // ── conversation list ──────────────────────────────────────────────────────
  const [conversations, setConversations] = useState<ConversationInfo[]>([]);
  const [convLoading, setConvLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // ── active conversation ───────────────────────────────────────────────────
  const [activeConv, setActiveConv] = useState<ConversationInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [msgLoading, setMsgLoading] = useState(false);

  // ── compose ───────────────────────────────────────────────────────────────
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  // ── ws connection state ───────────────────────────────────────────────────
  const [_wsConnected, setWsConnected] = useState(false);

  // ── refs ──────────────────────────────────────────────────────────────────
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const convPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeConvIdRef = useRef<string | null>(null);
  const wsSubIdRef = useRef<string | null>(null);
  const wsConvSubIdRef = useRef<string | null>(null);
  const initializedRef = useRef(false);

  // ── load conversations ────────────────────────────────────────────────────
  const loadConversations = useCallback(async (): Promise<ConversationInfo[]> => {
    try {
      const data = await messageService.getConversations();
      setConversations(data);
      return data;
    } catch {
      return [];
    } finally {
      setConvLoading(false);
    }
  }, []);

  // ── load messages for active conversation ─────────────────────────────────
  const loadMessages = useCallback(async (userId: string, silent = false) => {
    if (!silent) setMsgLoading(true);
    try {
      const data = await messageService.getConversation(userId, 0, 100);
      // Backend returns newest-first; reverse for display (oldest at top)
      setMessages([...(data.content ?? [])].reverse());
    } catch {
      // silent
    } finally {
      setMsgLoading(false);
    }
  }, []);

  const openConversation = useCallback(
    async (conv: ConversationInfo) => {
      setActiveConv(conv);
      activeConvIdRef.current = conv.participantId;
      setMessages([]);

      // Unsubscribe from previous conversation topic
      if (wsSubIdRef.current) {
        wsService.unsubscribe(wsSubIdRef.current);
        wsSubIdRef.current = null;
      }

      await loadMessages(conv.participantId);

      // Mark as read
      messageService.markConversationAsRead(conv.participantId).catch(() => {});

      // Update unread count in sidebar
      setConversations((prev) =>
        prev.map((c) =>
          c.participantId === conv.participantId ? { ...c, unreadCount: 0 } : c
        )
      );

      // Subscribe to real-time messages for this conversation via WebSocket
      if (wsService.isConnected) {
        wsSubIdRef.current = wsService.subscribe(
          `/user/queue/messages`,
          (frame) => {
            try {
              const incoming: ChatMessage = JSON.parse(frame.body);
              // Only append if message belongs to the active conversation
              if (
                incoming.senderId === activeConvIdRef.current ||
                incoming.receiverId === activeConvIdRef.current
              ) {
                setMessages((prev) => {
                  // Deduplicate by id
                  if (prev.some((m) => m.id === incoming.id)) return prev;
                  return [...prev, incoming];
                });
                // Update conversation preview
                setConversations((prev) =>
                  prev.map((c) =>
                    c.participantId === incoming.senderId
                      ? { ...c, lastMessage: incoming.content, lastMessageAt: incoming.createdAt, unreadCount: 0 }
                      : c
                  )
                );
                messageService.markConversationAsRead(incoming.senderId).catch(() => {});
              }
            } catch {
              // malformed frame — ignore
            }
          },
          `conv-${conv.participantId}`
        );
      }
    },
    [loadMessages]
  );

  // ── bootstrap: WebSocket + load convs ─────────────────────────────────────
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    // Connect WebSocket
    wsService.connect()
      .then(() => {
        setWsConnected(true);

        // Subscribe to new-conversation notifications (incoming messages from new contacts)
        wsConvSubIdRef.current = wsService.subscribe(
          '/user/queue/conversations',
          (frame) => {
            try {
              const updated: ConversationInfo = JSON.parse(frame.body);
              setConversations((prev) => {
                const exists = prev.some((c) => c.participantId === updated.participantId);
                if (exists) {
                  return prev.map((c) =>
                    c.participantId === updated.participantId ? { ...c, ...updated } : c
                  );
                }
                return [updated, ...prev];
              });
            } catch {
              // ignore
            }
          },
          'conv-list-updates'
        );
      })
      .catch(() => {
        // WebSocket unavailable — fall back to polling
        convPollRef.current = setInterval(loadConversations, 10_000);
      });

    loadConversations().then((convs) => {
      if (initialParticipantId) {
        const existing = convs.find((c) => c.participantId === initialParticipantId);
        if (existing) {
          openConversation(existing);
        } else {
          const virtual: ConversationInfo = {
            participantId: initialParticipantId,
            participantName: initialParticipantName ?? 'User',
            participantAvatar: undefined,
            lastMessage: '',
            lastMessageAt: new Date().toISOString(),
            unreadCount: 0,
            isOnline: false,
          };
          setConversations((prev) => [virtual, ...prev]);
          openConversation(virtual);
        }
      }
    });

    return () => {
      if (convPollRef.current) clearInterval(convPollRef.current);
      if (wsSubIdRef.current) wsService.unsubscribe(wsSubIdRef.current);
      if (wsConvSubIdRef.current) wsService.unsubscribe(wsConvSubIdRef.current);
      wsService.disconnect();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── pictures: instructors and admins only (the server checks it too) ───────
  const canSendPictures = currentUser?.role === 'INSTRUCTOR' || currentUser?.role === 'ADMIN';
  const pictureInputRef = useRef<HTMLInputElement>(null);
  const [pictureError, setPictureError] = useState('');

  const onPicturePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeConv || sending) return;
    setPictureError('');
    setSending(true);
    try {
      const ready = await prepareShopImage(file); // shrinks big photos to about 1 MB
      const url = await messageService.uploadAttachment(ready);
      setSending(false);
      await sendMessage(url);
    } catch {
      setPictureError(t('chat.pictureError', 'This picture could not be sent. Use a JPG, PNG or WebP photo.'));
      setSending(false);
    }
  };

  // ── send message ──────────────────────────────────────────────────────────
  const sendMessage = async (attachmentUrl?: string) => {
    if ((!draft.trim() && !attachmentUrl) || !activeConv || sending) return;
    const text = draft.trim();
    setSending(true);
    setDraft('');

    // Optimistic: add immediately
    const optimistic: ChatMessage = {
      id: `tmp-${Date.now()}`,
      senderId: currentUser?.id ?? '',
      senderName: currentUser?.fullName ?? 'Me',
      senderAvatar: currentUser?.avatarUrl,
      receiverId: activeConv.participantId,
      receiverName: activeConv.participantName,
      content: text,
      attachmentUrl: attachmentUrl ?? null,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);

    try {
      const sent = await messageService.sendMessage(activeConv.participantId, text, attachmentUrl);
      // Replace optimistic with real
      setMessages((prev) => prev.map((m) => (m.id === optimistic.id ? sent : m)));

      // Update conversation list preview
      setConversations((prev) =>
        prev.map((c) =>
          c.participantId === activeConv.participantId
            ? { ...c, lastMessage: text || t('chat.photo', 'Photo'), lastMessageAt: sent.createdAt }
            : c
        )
      );
    } catch {
      // Remove optimistic on failure
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setDraft(text); // restore
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // ── filtered conversations ─────────────────────────────────────────────────
  const filteredConvs = conversations.filter((c) =>
    c.participantName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalUnread = conversations.reduce((s, c) => s + (c.unreadCount ?? 0), 0);

  // ── render ────────────────────────────────────────────────────────────────
  return (
    <div className="row">
      {sidebar && (
        <div className="col-lg-3">
          {sidebar}
        </div>
      )}

      <div className={sidebar ? 'col-lg-9' : 'col-lg-12'}>
        <div className="instructor-message lx-chat">
          <h5 className="page-title d-flex align-items-center gap-2">
            Messages
            {totalUnread > 0 && (
              <span className="badge bg-danger rounded-pill">{totalUnread}</span>
            )}
          </h5>

          <div className="row g-0 border rounded-3 overflow-hidden" style={{ minHeight: '600px' }}>
            {/* ── LEFT: conversation list ─────────────────────────────── */}
            <div className="col-lg-5 border-end d-flex flex-column">
              <div className="p-3 border-bottom">
                <div className="input-icon">
                  <span className="input-icon-addon">
                    <i className="isax isax-search-normal-1 fs-14" />
                  </span>
                  <input
                    type="text"
                    className="form-control form-control-md"
                    placeholder="Search conversations…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              <div className="overflow-auto flex-grow-1" style={{ maxHeight: '540px' }}>
                {convLoading ? (
                  <div className="d-flex justify-content-center align-items-center py-5">
                    <Spin />
                  </div>
                ) : filteredConvs.length === 0 ? (
                  <LxEmptyState
                    compact
                    icon={searchQuery ? 'isax-search-normal-1' : 'isax-message'}
                    title={searchQuery ? t('emptyStates.chatSearchTitle', 'No matching conversations') : t('emptyStates.chatTitle', 'No conversations yet')}
                    text={searchQuery ? t('emptyStates.chatSearchText', 'Try another name or clear the search.') : t('emptyStates.chatText', 'Your conversations with students and instructors will appear here.')}
                  />
                ) : (
                  filteredConvs.map((conv) => (
                    <button
                      key={conv.participantId}
                      type="button"
                      className={`d-flex justify-content-between align-items-center w-100 px-3 py-3 border-bottom text-start bg-transparent border-start-0 border-end-0 border-top-0 chat-member${
                        activeConv?.participantId === conv.participantId
                          ? ' active bg-light'
                          : ''
                      }`}
                      onClick={() => openConversation(conv)}
                    >
                      <div className="d-flex align-items-center overflow-hidden">
                        <div className="flex-shrink-0 me-2 position-relative">
                          <MemberBadgeAvatar
                            avatarUrl={avatar(conv.participantAvatar)}
                            name={conv.participantName}
                            userId={conv.participantId}
                            role={(conv as any).participantRole}
                            size="sm"
                          />
                          {conv.isOnline && (
                            <span
                              className="position-absolute badge rounded-circle lx-online-dot"
                              style={{ width: 10, height: 10, padding: 0, bottom: 2, right: 2 }}
                            />
                          )}
                        </div>
                        <div className="overflow-hidden">
                          <p className="mb-0 fw-semibold text-truncate">{conv.participantName}</p>
                          <small className="text-muted text-truncate d-block">
                            {conv.lastMessage || 'No messages yet'}
                          </small>
                        </div>
                      </div>
                      <div className="flex-shrink-0 ms-2 text-end">
                        <small className="text-muted d-block">
                          {formatTime(conv.lastMessageAt)}
                        </small>
                        {conv.unreadCount > 0 && (
                          <span className="badge bg-primary rounded-pill mt-1">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* ── RIGHT: message thread ──────────────────────────────── */}
            <div className="col-lg-7 d-flex flex-column">
              {!activeConv ? (
                <div className="d-flex flex-column align-items-center justify-content-center flex-grow-1">
                  <LxEmptyState
                    icon="isax-message-text-1"
                    title={t('emptyStates.chatPickTitle', 'Choose a conversation')}
                    text={t('emptyStates.chatPickText', 'Select a conversation to start chatting.')}
                  />
                </div>
              ) : (
                <>
                  {/* Chat header */}
                  <div className="d-flex align-items-center px-3 py-2 border-bottom bg-light">
                    <div className="me-2">
                      <MemberBadgeAvatar
                        avatarUrl={avatar(activeConv.participantAvatar)}
                        name={activeConv.participantName}
                        userId={activeConv.participantId}
                        role={(activeConv as any).participantRole}
                        size="sm"
                      />
                    </div>
                    <div>
                      <p className="mb-0 fw-semibold">{activeConv.participantName}</p>
                      <small className="text-muted">
                        {activeConv.isOnline ? (
                          <span className="text-success">● Online</span>
                        ) : (
                          'Offline'
                        )}
                      </small>
                    </div>
                  </div>

                  {/* Messages */}
                  <div
                    className="flex-grow-1 overflow-auto p-3"
                    style={{ maxHeight: '460px', minHeight: '200px' }}
                  >
                    {msgLoading ? (
                      <div className="d-flex justify-content-center py-5">
                        <Spin />
                      </div>
                    ) : messages.length === 0 ? (
                      <LxEmptyState
                        compact
                        icon="isax-message-add-1"
                        title={t('emptyStates.messagesTitle', 'No messages yet')}
                        text={t('emptyStates.messagesText', 'Say hello! Your first message starts the conversation.')}
                      />
                    ) : (
                      messages.map((msg) => {
                        const isMine = msg.senderId === currentUser?.id;
                        return (
                          <div
                            key={msg.id}
                            className={`d-flex mb-3${isMine ? ' flex-row-reverse' : ''}`}
                          >
                            {!isMine && (
                              <div className="flex-shrink-0 me-2 align-self-end">
                                <MemberBadgeAvatar
                                  avatarUrl={avatar(msg.senderAvatar)}
                                  name={msg.senderName}
                                  userId={msg.senderId}
                                  role={(msg as any).senderRole}
                                  size="sm"
                                />
                              </div>
                            )}
                            <div
                              className={`d-flex flex-column${isMine ? ' align-items-end me-2' : ' align-items-start'}`}
                              style={{ maxWidth: '72%' }}
                            >
                              {msg.attachmentUrl && (
                                <a href={getFileUrl(msg.attachmentUrl) ?? msg.attachmentUrl} target="_blank" rel="noopener noreferrer"
                                   className={`lx-chat-photo${isMine ? ' is-mine' : ''}`}>
                                  <img src={getFileUrl(msg.attachmentUrl) ?? msg.attachmentUrl} alt={t('chat.photo', 'Photo')} loading="lazy" />
                                </a>
                              )}
                              {msg.content && (
                                <div
                                  className={`lx-bubble ${isMine ? 'is-mine' : 'is-theirs'}`}
                                >
                                  {msg.content}
                                </div>
                              )}
                              <small
                                className="text-muted mt-1"
                                title={formatFullTime(msg.createdAt)}
                              >
                                {formatTime(msg.createdAt)}
                                {isMine && (
                                  <span className="ms-1">
                                    {msg.isRead ? (
                                      <i className="fa fa-check-double lx-chat-read" />
                                    ) : (
                                      <i className="fa fa-check text-muted" />
                                    )}
                                  </span>
                                )}
                              </small>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Compose */}
                  {pictureError && <p className="px-3 pt-2 mb-0 text-danger" style={{ fontSize: 12.5 }} role="alert">{pictureError}</p>}
                  <div className="border-top p-3 d-flex gap-2 align-items-end">
                    {canSendPictures && (
                      <>
                        <input ref={pictureInputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onPicturePicked} />
                        <button
                          type="button"
                          className="btn btn-light d-inline-flex align-items-center flex-shrink-0 lx-chat-attach"
                          onClick={() => pictureInputRef.current?.click()}
                          disabled={sending}
                          aria-label={t('chat.sendPicture', 'Send a picture')}
                          title={t('chat.sendPicture', 'Send a picture')}
                        >
                          <i className="isax isax-gallery-add" />
                        </button>
                      </>
                    )}
                    <textarea
                      ref={inputRef}
                      className="form-control"
                      rows={1}
                      placeholder={t('chat.placeholder', 'Type a message… (Enter to send, Shift+Enter for new line)')}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={handleKeyDown}
                      style={{ resize: 'none', maxHeight: '120px', overflowY: 'auto' }}
                      disabled={sending}
                    />
                    <button
                      type="button"
                      className="btn btn-primary d-inline-flex align-items-center flex-shrink-0"
                      onClick={() => sendMessage()}
                      disabled={!draft.trim() || sending}
                    >
                      {sending ? (
                        <Spin size="small" />
                      ) : (
                        <i className="isax isax-send-2" />
                      )}
                    </button>
                  </div>
                  <p className="px-3 pb-2 mb-0 text-muted" style={{ fontSize: 11.5 }}>
                    <i className="isax isax-shield-tick me-1" />
                    {t('chat.safetyNote', "Be kind. For everyone's safety, the SARALÖWE team can review conversations.")}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatPage;

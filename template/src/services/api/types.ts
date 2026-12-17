// ============================================
// API Response Types
// ============================================

export interface ApiResponse<T> {
  data: T;
  message?: string;
  success: boolean;
}

export interface PaginatedResponse<T> {
  content: T[];
  totalPages: number;
  totalElements: number;
  size: number;
  /** Zero-based page index (backend PageResponse field name is `page`). */
  page: number;
  first: boolean;
  last: boolean;
  hasNext?: boolean;
  hasPrevious?: boolean;
}

export interface ApiError {
  message: string;
  status: number;
  errors?: Record<string, string>;
}

// ============================================
// User & Auth Types
// ============================================

export type UserRole = 'STUDENT' | 'INSTRUCTOR' | 'ADMIN' | 'BRAND';
export type SubscriptionStatus = 'ACTIVE' | 'CANCELLED' | 'EXPIRED' | 'PAST_DUE' | 'NONE';

export interface User {
  id: string;
  /** Badge numbers (sent by /auth/me and admin user lists) — drive the real gemstone badge. */
  completedCourses?: number;
  enrolledCourses?: number;
  completedLessons?: number;
  certificates?: number;
  quizzesTaken?: number;
  avgQuizScore?: number | null;
  gradedAssignments?: number;
  avgAssignmentScore?: number | null;
  bestAssignmentScore?: number | null;
  activeWeeks?: number;
  communityPosts?: number;
  communityContributions?: number;
  reviews?: number;
  completedMasterclasses?: number;
  liveMasterclasses?: number;
  /** Elite badge: the chef's approval date (null = not approved). */
  eliteApprovedAt?: string | null;
  /** Badge level kept from before the harder ladder. */
  badgeFloor?: number;
  /** Super admin: an admin who also sees platform monitoring. */
  superAdmin?: boolean;
  email: string;
  fullName: string;
  avatarUrl?: string;
  bio?: string;
  phone?: string;
  role: UserRole;
  isEmailVerified: boolean;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionEndDate?: string;
  socialLinks?: string;
  createdAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
}

export interface LoginResponse extends AuthTokens {
  tokenType: string;
  expiresIn: number;
  user: User;
}

export interface RegisterResponse extends AuthTokens {
  tokenType: string;
  expiresIn: number;
  user: User;
}

export interface UpdateProfileRequest {
  fullName?: string;
  bio?: string;
  phone?: string;
  socialLinks?: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

// ============================================
// Course Types
// ============================================

export interface PlatformStats {
  totalCourses: number;
  totalEnrollments: number;
  totalInstructors: number;
  totalStudents: number;
}

export interface FeaturedInstructor {
  id: string;
  fullName: string;
  avatarUrl?: string;
  bio?: string;
  totalCourses: number;
  totalStudents: number;
  averageRating: number;
}

export type CourseLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'ALL_LEVELS';
export type CourseStatus = 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED' | 'REJECTED' | 'ARCHIVED';
export type EnrollmentType = 'FREE' | 'SUBSCRIPTION' | 'PURCHASE' | 'GIFT';

export interface CourseCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  displayOrder?: number;
  coursesCount: number;
  nameEn?: string;
  nameAr?: string;
  descriptionEn?: string;
  descriptionAr?: string;
  /** Raw (untranslated) base name/description - what the admin edit form loads and saves. */
  baseName?: string;
  baseDescription?: string;
}

export interface CourseInstructor {
  id: string;
  fullName: string;
  avatarUrl?: string;
  headline?: string;
  totalStudents: number;
  averageRating: number;
}

export interface Course {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  thumbnailUrl?: string;
  previewVideoUrl?: string;
  level: CourseLevel;
  status: CourseStatus;
  price?: number;
  originalPrice?: number;
  currency?: string;
  requiresPurchase: boolean;
  courseType?: 'PLAN' | 'MASTERCLASS';
  masterclassFormat?: 'RECORDED' | 'LIVE';
  reservationWhatsapp?: string;
  /** Seat limit for a LIVE masterclass; null = unlimited. */
  maxStudents?: number | null;
  /** LIVE masterclass session: yyyy-MM-dd, HH:mm[:ss], venue. */
  sessionDate?: string | null;
  sessionStartTime?: string | null;
  sessionEndTime?: string | null;
  sessionLocation?: string | null;
  /** Confirmed paid seats (LIVE masterclass with a seat limit). */
  seatsTaken?: number | null;
  /** Seats still bookable (capacity − paid − in-progress card payments). */
  seatsRemaining?: number | null;
  isBeginner: boolean;
  durationMinutes: number;
  lessonsCount: number;
  modulesCount: number;
  enrolledCount: number;
  ratingAverage: number;
  ratingCount: number;
  language?: string;
  category: CourseCategory;
  instructor: CourseInstructor;
  tags: string;
  requirements: string;
  whatYouWillLearn: string;
  targetAudience?: string;
  createdAt: string;
  updatedAt?: string;
  publishedAt?: string;
  isEnrolled?: boolean;
  isWishlisted?: boolean;
  enrollmentProgress?: number;
  /** True when the current user already holds a certificate for this course. */
  hasMyCertificate?: boolean;
  // multilingual translation fields
  titleEn?: string;
  descriptionEn?: string;
  titleAr?: string;
  titleFr?: string;
  descriptionAr?: string;
  descriptionFr?: string;
  /** In the visitor's language when it needed translating (null = show the original). */
  shortDescriptionTr?: string | null;
  whatYouWillLearnTr?: string | null;
  requirementsTr?: string | null;
  /** As typed, never translated: edit forms start from these. */
  sourceTitle?: string;
  sourceDescription?: string;
}

export interface CourseModule {
  id: string;
  title: string;
  description?: string;
  titleTr?: string | null;
  descriptionTr?: string | null;
  orderIndex: number;
  lessonsCount?: number;
  totalDurationSeconds?: number;
  lessons: CourseLesson[];
  // Computed helper for templates
  duration?: number;
}

export interface CourseLesson {
  titleTr?: string | null;
  descriptionTr?: string | null;
  id: string;
  title: string;
  description?: string;
  orderIndex: number;
  videoDurationSeconds?: number;
  duration?: number; // in minutes (computed)
  isFreePreview?: boolean;
  isPreview?: boolean; // backend field name
  isCompleted?: boolean;
  watchProgress?: number;
  contentType: 'VIDEO' | 'TEXT' | 'QUIZ';
  hasResources?: boolean;
  videoStatus?: string;
  muxPlaybackId?: string;
  muxAssetId?: string;
}

export interface LessonDetail extends CourseLesson {
  videoUrl?: string;
  textContent?: string;
  textContentTr?: string | null;
  resources: LessonResource[];
}

export interface LessonResource {
  id: number;
  name: string;
  type: string;
  url: string;
  size: number;
}

export interface CourseReview {
  id: number;
  rating: number;
  comment: string;
  user: {
    id: number;
    fullName: string;
    avatarUrl?: string;
  };
  createdAt: string;
  updatedAt?: string;
  isOwner?: boolean;
}

export interface CreateReviewRequest {
  rating: number;
  reviewText: string;
}

// ============================================
// Enrollment & Progress Types
// ============================================

export interface Enrollment {
  id: string;
  courseId: string;
  courseTitle: string;
  courseSlug: string;
  courseThumbnail?: string;
  courseCategory?: string;
  instructorName?: string;
  enrollmentType: EnrollmentType;
  progressPercentage: number;
  completedLessons: number;
  totalLessons: number;
  isCompleted: boolean;
  enrolledAt: string;
  lastAccessedAt?: string;
  completedAt?: string;
  isActive: boolean;
  certificateId?: string;
}

export interface LessonProgress {
  lessonId: number;
  watchedSeconds: number;
  isCompleted: boolean;
}

// ============================================
// Subscription & Payment Types
// ============================================

export type PaymentStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED' | 'CANCELLED';

export interface SubscriptionPlan {
  planId: string;        // matches backend planId field
  name: string;
  description?: string;
  price: number;
  currency: string;
  billingPeriod: string; // matches backend billingPeriod field
  features: string[];
  isPopular?: boolean;
  /** Normal price (crossed out while an offer runs). */
  regularPrice?: number;
  /** Limited-time offer (sent before and during its window). */
  promoId?: string;
  promoTheme?: string;
  promoPrice?: number;
  promoStartsAt?: string;
  promoEndsAt?: string;
  /** Server clock (ISO) — countdowns are aligned to it. */
  serverTime?: string;
  /** Scheduled normal price not started yet (e.g. 2299 from 1 January 2027). */
  nextPrice?: number;
  nextPriceAt?: string;
}

export interface Subscription {
  id: string;                    // UUID
  planType: string;              // e.g. "yearly"
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;      // expiry date
  cancelAtPeriodEnd: boolean;
  amount: number;
  currency: string;
  renewalCount: number;
  lastPaymentAt?: string;
  nextBillingDate?: string;
  createdAt: string;
}

export interface PaymentTransaction {
  id: string;                     // UUID
  payzoneOrderId?: string;        // e.g. "CRS-XXXXXXXX"
  payzoneTransactionId?: string;  // payment gateway txn ID
  transactionType: 'COURSE_PURCHASE' | 'SUBSCRIPTION';
  courseName?: string;            // populated for COURSE_PURCHASE
  amount: number;
  currency: string;
  status: PaymentStatus;
  paymentMethod?: string;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
  // Admin-only fields (populated by /admin/transactions endpoint)
  userName?: string;
  userEmail?: string;
}

export interface InitiatePaymentResponse {
  paymentUrl: string;
  transactionId: string;
}

// ============================================
// Certificate Types
// ============================================

export interface Certificate {
  id: string;
  certificateNumber: string;
  studentName: string;
  studentEmail?: string;
  courseId: string;
  courseTitle: string;
  instructorName?: string;
  pdfUrl?: string;
  completionDate: string;
  issuedAt: string;
}

// ============================================
// Community Types
// ============================================

export type PostType = 'DISCUSSION' | 'QUESTION' | 'ANNOUNCEMENT' | 'SHOWCASE' | 'CHALLENGE';

export interface CommunityPost {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  title: string;
  content: string;
  images?: string[];
  postType: PostType;
  isPinned: boolean;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  isEdited: boolean;
  isLikedByCurrentUser: boolean;
  createdAt: string;
  updatedAt?: string;
  achievementText?: string;
  achievementIcon?: string;
}

export interface CommunityComment {
  id: string;
  postId: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  content: string;
  likesCount: number;
  isEdited: boolean;
  isLikedByCurrentUser: boolean;
  replies?: CommunityComment[];
  createdAt: string;
  achievementText?: string;
  achievementIcon?: string;
  achievementFileUrl?: string;
  userRole?: string;
  parentCommentId?: string | null;
  /** People tagged with @ in the comment. */
  mentions?: CommentMention[];
}

export interface CommentMention {
  id: string;
  name: string;
}

export interface CreatePostRequest {
  title: string;
  content: string;
  postType: PostType;
  imageUrls?: string[];
  achievementText?: string;
  achievementIcon?: string;
}

// ============================================
// Messaging Types
// ============================================

export interface Conversation {
  userId: number;
  fullName: string;
  avatarUrl?: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

export interface Message {
  id: number;
  content: string;
  senderId: number;
  receiverId: number;
  isRead: boolean;
  createdAt: string;
}

export interface SendMessageRequest {
  receiverId: number;
  content: string;
}

// ============================================
// Notification Types
// ============================================

export type NotificationType =
  | 'COURSE_ENROLLED'
  | 'COURSE_COMPLETED'
  | 'CERTIFICATE_ISSUED'
  | 'NEW_MESSAGE'
  | 'NEW_REVIEW'
  | 'SUBSCRIPTION_EXPIRING'
  | 'SUBSCRIPTION_RENEWED'
  | 'PAYMENT_RECEIVED'
  | 'ANNOUNCEMENT';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  /** Arabic version, when the notification was written in both languages. */
  titleAr?: string | null;
  messageAr?: string | null;
  isRead: boolean;
  linkUrl?: string;
  imageUrl?: string;
  createdAt: string;
}

export interface NotificationPreferences {
  emailNotifications: boolean;
  courseUpdates: boolean;
  promotionalEmails: boolean;
  communityUpdates: boolean;
}

// ============================================
// Public Instructor Profile
// ============================================

export interface PublicInstructorProfile {
  id: string;
  fullName: string;
  avatarUrl?: string;
  bio?: string;
  socialLinks?: string; // JSON string: { facebook, instagram, twitter, youtube, linkedin, website }
  totalCourses: number;
  totalStudents: number;
  averageRating: number;
  totalReviews: number;
}

// ============================================
// Instructor Types
// ============================================

/** Mirrors DashboardResponse.InstructorDashboard on the server. */
export interface InstructorDashboard {
  totalStudents: number;
  totalCourses: number;
  totalEarnings: number;
  /** Earnings not paid out yet. */
  pendingEarnings: number;
  /** Earnings since the 1st of this month. */
  monthlyEarnings: number;
  lastMonthEarnings?: number;
  newEnrollmentsThisWeek?: number;
  submissionsToGrade?: number;
  recentEnrollments?: {
    student?: { fullName?: string };
    course?: { id?: string; title?: string };
    enrolledAt: string;
  }[];
  /** Last 6 months, oldest first; month is "YYYY-MM". */
  revenueHistory?: { month: string; revenue: number }[];
}

export interface InstructorEarning {
  id: string;
  sourceType: 'COURSE_PURCHASE' | 'SUBSCRIPTION_SHARE';
  courseId?: string;
  courseName?: string;
  amount: number;
  platformFee: number;
  netAmount: number;
  currency: string;
  payoutStatus: 'PENDING' | 'PAID' | 'CANCELLED';
  description?: string;
  createdAt: string;
}

export interface MonthlyBreakdown {
  month: string;   // "Jan 2025"
  amount: number;
}

export interface EarningsSummary {
  totalEarnings: number;
  pendingEarnings: number;
  monthlyEarnings: number;
  totalPaidOut: number;
  monthlyBreakdown: MonthlyBreakdown[];
}

export interface PayoutRequest {
  amount: number;
  paymentMethod: string;
  bankAccountInfo: string;
  notes?: string;
}

export interface Payout {
  id: string;
  amount: number;
  currency: string;
  status: 'REQUESTED' | 'PROCESSING' | 'COMPLETED' | 'REJECTED';
  paymentMethod?: string;
  transactionReference?: string;
  notes?: string;
  createdAt: string;
  processedAt?: string;
  completedAt?: string;
}

// ============================================
// Admin Types
// ============================================

export interface CourseStats {
  course: Course;
  enrollmentsCount: number;
  revenue: number;
  averageRating: number;
}

export interface UserStats {
  user: User;
  studentsCount: number;
  coursesCount: number;
  totalRevenue: number;
}

export interface MonthlyRevenue {
  month: string;
  revenue: number;
  enrollments: number;
}

export interface AdminDashboard {
  totalUsers: number;
  totalStudents: number;
  totalInstructors: number;
  totalCourses: number;
  totalEnrollments: number;
  totalRevenue: number;
  monthlyRevenue: number;
  activeSubscriptions: number;
  newUsersThisMonth: number;
  revenueThisMonth: number;
  topCourses: CourseStats[];
  topInstructors: UserStats[];
  revenueHistory: MonthlyRevenue[];
  userGrowthChart: {
    date: string;
    users: number;
  }[];
  revenueChart: {
    date: string;
    amount: number;
  }[];
}

export interface AdminUser extends User {
  isBanned: boolean;
  bannedAt?: string;
  banReason?: string;
  enrollmentsCount: number;
  lastLoginAt?: string;
  /** Courses completed — drives the real badge level. */
  completedCourses?: number;
}

// ============================================
// Quiz Types
// ============================================

export type QuestionType = 'MULTIPLE_CHOICE' | 'MULTIPLE_SELECT' | 'TRUE_FALSE';

export interface AnswerOption {
  id?: number;
  text: string;
  isCorrect: boolean;
  orderIndex: number;
}

export interface QuizQuestion {
  id?: number;
  type: QuestionType;
  text: string;
  points: number;
  options: AnswerOption[];
  explanation?: string;
  orderIndex: number;
}

export interface Quiz {
  id: string; // UUID
  courseId: string; // UUID
  courseName?: string;
  lessonId?: string; // UUID — linked lesson (nullable)
  title: string;
  description?: string;
  passingScore: number;
  duration: number; // in minutes
  shuffleQuestions: boolean;
  showCorrectAnswers: boolean;
  allowRetake: boolean;
  maxAttempts: number;
  questions: QuizQuestion[];
  totalPoints: number;
  questionCount: number;
  status: 'DRAFT' | 'PUBLISHED';
  createdAt: string;
  updatedAt: string;
}

export interface CreateQuizRequest {
  courseId: string; // UUID string
  lessonId?: string; // UUID string — optional lesson link
  title: string;
  description?: string;
  passingScore: number;
  duration: number;
  shuffleQuestions: boolean;
  showCorrectAnswers: boolean;
  allowRetake: boolean;
  maxAttempts: number;
  questions: Omit<QuizQuestion, 'id'>[];
}

export interface UpdateQuizRequest extends Partial<CreateQuizRequest> {}

// Quiz Attempt Types (for students)
export interface QuizAttempt {
  id: string; // UUID
  quizId?: string; // UUID
  quizTitle?: string;
  studentId?: string; // UUID
  studentName?: string;
  studentEmail?: string;
  score: number;
  totalPoints: number;
  percentage: number;
  passed: boolean;
  violated?: boolean;
  status?: string;
  startedAt?: string;
  submittedAt?: string;
  completedAt?: string;
  timeSpent?: number; // in seconds
  attemptNumber?: number;
  /** Results page: attempts this student may use (quiz limit + extra given) and has used */
  allowedAttempts?: number;
  usedAttempts?: number;
}

export interface QuizExtraAttempt {
  id: string;
  studentId: string;
  studentName: string;
  attempts: number;
  reason: string;
  grantedBy?: string | null;
  createdAt: string;
}

export interface QuizAnswer {
  questionId: number;
  selectedOptionIds: number[];
}

export interface SubmitQuizRequest {
  answers: QuizAnswer[];
}

export interface QuizResult {
  attemptId: number;
  score: number;
  totalPoints: number;
  percentage: number;
  passed: boolean;
  timeSpent: number;
  questionResults: {
    questionId: number;
    questionText: string;
    isCorrect: boolean;
    pointsEarned: number;
    pointsPossible: number;
    selectedOptionIds: number[];
    correctOptionIds: number[];
    explanation?: string;
  }[];
}

// ============================================
// Query Parameters
// ============================================

export interface PaginationParams {
  page?: number;
  size?: number;
  sort?: string;
}

export interface CourseQueryParams extends PaginationParams {
  search?: string;
  categoryId?: string;
  level?: CourseLevel;
  isPremium?: boolean;
  isFree?: boolean;
  minRating?: number;
  instructorId?: string;
  sortBy?: string;   // backend-expected sort keyword: newest | popular | rating | price_asc | price_desc
  courseType?: 'PLAN' | 'MASTERCLASS';
  masterclassFormat?: 'RECORDED' | 'LIVE';
  reservationWhatsapp?: string;
  /** Seat limit for a LIVE masterclass; null = unlimited. */
  maxStudents?: number | null;
}

// ============================================
// Live masterclass reservations (instructor)
// ============================================

export interface MasterclassParticipant {
  reservationId: string;
  userId?: string | null;
  /** Invoice of this reservation (card payment, or manual booking with an amount), once issued. */
  invoiceId?: string | null;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  amount?: number | null;
  currency: string;
  /** MANUAL = added by the instructor (WhatsApp booking paid outside the platform). */
  paymentStatus: 'COMPLETED' | 'REFUNDED' | 'MANUAL';
  bookingStatus: 'CONFIRMED' | 'CANCELLED';
  source?: 'CARD' | 'MANUAL';
  note?: string | null;
  reservedAt: string;
}

export interface AddManualParticipantPayload {
  fullName: string;
  phone?: string;
  email?: string;
  amountPaid?: number;
  note?: string;
}

export interface MasterclassParticipants {
  courseId: string;
  title: string;
  slug: string;
  sessionDate?: string | null;
  sessionStartTime?: string | null;
  sessionEndTime?: string | null;
  sessionLocation?: string | null;
  price: number;
  currency: string;
  capacity?: number | null;
  confirmedParticipants: number;
  pendingHolds: number;
  remainingPlaces?: number | null;
  totalRevenue: number;
  /** Amounts entered for manually added participants. */
  manualRevenue?: number | null;
  participants: MasterclassParticipant[];
}

// ============================================
// Assignment Types
// ============================================

export type AssignmentStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED';

export interface Assignment {
  id: string;
  courseId: string;
  courseTitle?: string;
  instructorId?: string;
  title: string;
  description?: string;
  instructions?: string;
  /** Arabic version; the plain fields hold the English (default) text. */
  titleAr?: string;
  descriptionAr?: string;
  instructionsAr?: string;
  dueDate?: string;
  totalMark: number;
  status: AssignmentStatus;
  submissionsCount?: number;
  /** Student views: the current student's submission state for this assignment. */
  mySubmissionStatus?: 'NONE' | 'SUBMITTED' | 'GRADED';
  myGrade?: number | null;
  /** Student views: null while not marked; true when the mark reaches passPercentage. */
  myPassed?: boolean | null;
  /** Student views: one resubmission is allowed after a failing first mark. */
  myCanResubmit?: boolean;
  myAttemptNumber?: number;
  /** A mark of at least this % of totalMark passes (70). */
  passPercentage?: number;
  maxAttempts?: number;
  /** Every course of the assignment, primary first. */
  courseIds?: string[];
  courses?: { id: string; title: string; titleAr?: string; slug?: string }[];
  /** Printed on the certificate; null = primary course name. */
  certificateTitle?: string | null;
  /** Student views: true once every linked course is finished (lessons + published quizzes). */
  myUnlocked?: boolean;
  /** Student views: what is still missing, per linked course. */
  myMissing?: AssignmentRequirement[];
  createdAt: string;
}

/** One linked course a student still has to finish before an assignment unlocks. */
export interface AssignmentRequirement {
  courseId: string;
  courseTitle: string;
  courseTitleAr?: string;
  courseSlug?: string;
  noAccess: boolean;
  lessonsLeft: number;
  quizzesLeft: number;
}

export interface CreateAssignmentRequest {
  courseId: string;
  title: string;
  description?: string;
  instructions?: string;
  titleAr?: string;
  descriptionAr?: string;
  instructionsAr?: string;
  dueDate?: string;
  totalMark?: number;
  status?: AssignmentStatus;
}

export interface SubmitAssignmentRequest {
  content: string;
  fileUrl?: string;
}

export interface GradeSubmissionRequest {
  grade: number;
  feedback?: string;
}

export interface Submission {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  content: string;
  fileUrl?: string;
  grade?: number;
  totalMark: number;
  feedback?: string;
  gradedAt?: string;
  gradedByName?: string;
  submittedAt: string;
  /** 1, or 2 after the one resubmission allowed after a failing mark. */
  attemptNumber?: number;
  maxAttempts?: number;
  passPercentage?: number;
  /** null while not marked yet. */
  passed?: boolean | null;
  canResubmit?: boolean;
  /** First attempt's mark and feedback, once resubmitted. */
  previousGrade?: number | null;
  previousFeedback?: string | null;
}

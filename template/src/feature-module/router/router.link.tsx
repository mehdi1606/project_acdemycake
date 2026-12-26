import React, { lazy } from "react";
import ProtectedRoute from "../../components/ProtectedRoute";
import SuperAdminOnly from "../../components/SuperAdminOnly";
import { Navigate, Route } from "react-router";
import { all_routes } from "./all_routes";
import SubscriptionGuard from "../common/SubscriptionGuard";
import RoleGuard from "../common/RoleGuard";

// ── Lazy page imports (split each route into its own chunk) ──────────────────
const HomeOne                       = lazy(() => import("../HomePages/home-one/homeone"));
const CourseGrid                    = lazy(() => import("../Courses/courses-grid/courseGrid"));
const CourseList                    = lazy(() => import("../Courses/course-list/courseList"));
const MasterclassPage               = lazy(() => import("../Courses/masterclass/masterclassPage"));
const CourseCategory                = lazy(() => import("../Courses/course-category/courseCategory"));
const CourseWatch                   = lazy(() => import("../Courses/course-watch/courseWatch"));
const CourseCheckout                = lazy(() => import("../Courses/course-checkout/courseCheckout"));
const CourseDetails                 = lazy(() => import("../Courses/course-details/courseDetails"));
const AddNewCourse                  = lazy(() => import("../Courses/add-newCourse/addNewCourse"));
const CourseManage                  = lazy(() => import("../Instructor/instructor-course/CourseManage"));
const CourseTranslations            = lazy(() => import("../Instructor/instructor-course/CourseTranslations"));

const InstructorDashboard           = lazy(() => import("../Instructor/instructor-dashboard/instructorDashboard"));
const InstructorProfile             = lazy(() => import("../Instructor/instructor-profile/instructorProfile"));
const InstructorCertificate         = lazy(() => import("../Instructor/instructor-certificate/instructorCertificate"));
const InstructorCourse              = lazy(() => import("../Instructor/instructor-course/instructorCourse"));
const InstructorCourseGrid          = lazy(() => import("../Instructor/instructor-course/instructorCourseGrid"));
const InstructorAnnouncements       = lazy(() => import("../Instructor/instructor-announcements/instructorAnnouncements"));
const InstructorAssignment          = lazy(() => import("../Instructor/instructor-assignment/instructorAssignment"));
const InstructorQuiz                = lazy(() => import("../Instructor/instructor-quiz/instructorQuiz"));
const InstructorQuizResult          = lazy(() => import("../Instructor/instructor-quiz-result/instructorQuizResult"));
const InstructorQuizQuestions       = lazy(() => import("../Instructor/instructor-quiz-question/instructorQuizQuestions"));
const InstructorEarning             = lazy(() => import("../Instructor/instructor-earning/instructorEarning"));
const InstructorMasterclassReservations = lazy(() => import("../Instructor/instructor-masterclass-reservations/instructorMasterclassReservations"));
const InstructorStatement           = lazy(() => import("../Instructor/instructor-statement/instructorStatement"));
const InstructorMessage             = lazy(() => import("../Instructor/instructor-message/instructorMessage"));
const InstructorWishlist            = lazy(() => import("../Instructor/instructor-wishlist/instructorWishlist"));
const InstructorReviews             = lazy(() => import("../Instructor/instructor-reviews/instructorReviews"));
const InstructorOrders              = lazy(() => import("../Instructor/instructor-orders/instructorOrders"));
const InstructorReferral            = lazy(() => import("../Instructor/instructor-referral/instructorReferral"));
const InstructorProfileSettings     = lazy(() => import("../Instructor/instructor-settings/instructor-profile-settings/instructorProfile"));
const InstructorChangePassoword     = lazy(() => import("../Instructor/instructor-settings/instructor-change-password/instructorChangePassoword"));
const InstructorPlanSettings        = lazy(() => import("../Instructor/instructor-settings/instructor-plans-settings/instructorPlanSettings"));
const InstructorSocialprofileSettings = lazy(() => import("../Instructor/instructor-settings/instructor-socialprofile-settings/instructorSocialprofileSettings"));
const InstructorLinkedAccounts      = lazy(() => import("../Instructor/instructor-settings/instructor-linked-accounts/instructorLinkedAccounts"));
const InstructorNotification        = lazy(() => import("../Instructor/instructor-settings/instructor-notification/instructorNotification"));
const InstructorIntegrations        = lazy(() => import("../Instructor/instructor-settings/instructor-integrations/instructorIntegrations"));
const StudentGrid                   = lazy(() => import("../Instructor/student-grid/studentGrid"));
const StudentList                   = lazy(() => import("../Instructor/student-list/studentList"));
const StudentsDetails               = lazy(() => import("../Instructor/student-details/studentsDetails"));

const StudentDashboard              = lazy(() => import("../student/dashboard/studentDashboard"));
const StudentProfile                = lazy(() => import("../student/student-profile/studentProfile"));
const MemberProfilePage             = lazy(() => import("../members/MemberProfilePage"));
const MembersPage                   = lazy(() => import("../members/MembersPage"));
const StudentCourse                 = lazy(() => import("../student/student-course/studentCourse"));
const StudentCertificates           = lazy(() => import("../student/student-certificates/student-certificates"));
const StudentWishlist               = lazy(() => import("../student/student-wishlist/studentWishlist"));
const StudentReviews                = lazy(() => import("../student/student-reviews/studentReviews"));
const StudentQuiz                   = lazy(() => import("../student/student-quiz/studentQuiz"));
const StudentQuizQuestion           = lazy(() => import("../student/student-quiz-question/studentQuizQuestion"));
const StudentAssignment             = lazy(() => import("../student/student-assignment/studentAssignment"));
const StudentSubscription           = lazy(() => import("../student/student-subscription/studentSubscription"));
const EbooksPage                    = lazy(() => import("../Ebooks/ebooksPage"));
const ChallengePage                 = lazy(() => import("../Challenge/ChallengePage"));
const CakePage                      = lazy(() => import("../Challenge/CakePage"));
const VoteConfirmPage               = lazy(() => import("../Challenge/VoteConfirmPage"));
const AdminChallenge                = lazy(() => import("../admin/challenge/adminChallenge"));
const LivesPage                     = lazy(() => import("../lives/LivesPage"));
const LiveRoomPage                  = lazy(() => import("../lives/LiveRoomPage"));
const AdminLives                    = lazy(() => import("../admin/lives/adminLives"));
const EbookDetail                   = lazy(() => import("../Ebooks/ebookDetail"));
const EbookReader                   = lazy(() => import("../Ebooks/ebookReader"));
const StudentEbooks                 = lazy(() => import("../student/student-ebooks/studentEbooks"));
const StudentOrder                  = lazy(() => import("../student/student-order-history/studentOrder"));
const StudentRefferal               = lazy(() => import("../student/student-refferal/studentRefferal"));
const StudentMessage                = lazy(() => import("../student/student-message/studentMessage"));
const StudentTickets                = lazy(() => import("../student/student-tickets/studentTickets"));
const StudentSettings               = lazy(() => import("../student/student-settings/studentSettings"));
const StudentChangePassword         = lazy(() => import("../student/student-settings/student-change-password/studentChangePassword"));
const StudentSocialProfile          = lazy(() => import("../student/student-settings/student-social-profile/studentSocialProfile"));
const StudentLinkedAccounts         = lazy(() => import("../student/student-settings/student-linked-accounts/studentLinkedAccounts"));
const StudentNotification           = lazy(() => import("../student/student-settings/student-notifications/studentNotification"));

const AdminDashboard                = lazy(() => import("../admin/dashboard/adminDashboard"));
const AdminUsers                    = lazy(() => import("../admin/users/adminUsers"));
const AdminCourses                  = lazy(() => import("../admin/courses/adminCourses"));
const AdminPendingCourses           = lazy(() => import("../admin/courses/adminPendingCourses"));
const AdminCategories               = lazy(() => import("../admin/categories/adminCategories"));
const AdminTransactions             = lazy(() => import("../admin/transactions/adminTransactions"));
const AdminInvoices                 = lazy(() => import("../admin/invoices/adminInvoices"));
const AdminCaptures                 = lazy(() => import("../admin/captures/adminCaptures"));
const AdminBoutique                 = lazy(() => import("../admin/boutique/adminBoutique"));
const AdminPlatform                 = lazy(() => import("../admin/platform/adminPlatform"));
const AdminPackOrders               = lazy(() => import("../admin/pack-orders/adminPackOrders"));
const NouvelAn                      = lazy(() => import("../coffret/NouvelAn"));
const AdminMonitoring               = lazy(() => import("../admin/monitoring/adminMonitoring"));
const BoutiquePage                  = lazy(() => import("../Boutique/boutiquePage"));
const BoutiqueProducts              = lazy(() => import("../Boutique/boutiqueProducts"));
const BoutiqueProduct               = lazy(() => import("../Boutique/boutiqueProduct"));
const BoutiqueBasket                = lazy(() => import("../Boutique/boutiqueBasket"));
const ToolsPage                     = lazy(() => import("../tools/ToolsPage"));
const CakeServingCalculator         = lazy(() => import("../tools/CakeServingCalculator"));
const RecipeScaler                  = lazy(() => import("../tools/RecipeScaler"));
const GelatinConverter              = lazy(() => import("../tools/GelatinConverter"));
const MyBusiness                    = lazy(() => import("../business/MyBusiness"));
const BrandSpace                    = lazy(() => import("../brand/brandSpace"));
const AdminTickets                  = lazy(() => import("../admin/tickets/adminTickets"));
const AdminMessages                 = lazy(() => import("../admin/messages/adminMessages"));
const AdminInstagram                = lazy(() => import("../admin/instagram/adminInstagram"));
const AdminUpdates                  = lazy(() => import("../admin/updates/adminUpdates"));
const AdminSettings                 = lazy(() => import("../admin/settings/adminSettings"));
const AdminAnalytics                = lazy(() => import("../admin/analytics/adminAnalytics"));
const AdminSubscriptions            = lazy(() => import("../admin/subscriptions/adminSubscriptions"));
const AdminReports                  = lazy(() => import("../admin/reports/adminReports"));
const AdminCoupons                  = lazy(() => import("../admin/coupons/adminCoupons"));

const BlogGrid                      = lazy(() => import("../blog/blog-layouts/blogGrid"));
const CommunityPostDetail           = lazy(() => import("../community/CommunityPostDetail"));
const InstructorGrid                = lazy(() => import("../Pages/instructor/instructor-grid/instructorGrid"));
const InstructorList                = lazy(() => import("../Pages/instructor/instructor-list/instructorList"));
const InstructorDetails             = lazy(() => import("../Pages/instructor/instructor-details/instructor-details"));
const AboutUs                       = lazy(() => import("../Pages/about-us/aboutUs"));
const ContactUs                     = lazy(() => import("../Pages/contact-us/contactUs"));
const BecomeInstructor              = lazy(() => import("../Pages/become-instructor/becomeInstructor"));
const PricePlanning                 = lazy(() => import("../Pages/price-planning/pricePlanning"));
const PaymentCallback               = lazy(() => import("../Pages/payment-callback/paymentCallback"));
const Faq                           = lazy(() => import("../Pages/faq/faq"));
const TermsCondition                = lazy(() => import("../Pages/terms-condition/termsCondition"));
const PrivacyPolicy                 = lazy(() => import("../Pages/privacy-policy/privacyPolicy"));
const Login                         = lazy(() => import("../auth/login/login"));
const Register                      = lazy(() => import("../auth/register/register"));
const VerifyEmail                   = lazy(() => import("../auth/verify-email/verifyEmail"));
const ForgortPassword               = lazy(() => import("../auth/forgot-password/forgortPassword"));
const ResetPassword                 = lazy(() => import("../auth/reset-password/resetPassword"));
const Error404                      = lazy(() => import("../auth/error/error-404/error400"));
const Error500                      = lazy(() => import("../auth/error/error-500/error500"));
const Connect                       = lazy(() => import("../Pages/connect/connect"));
const InstallApp                    = lazy(() => import("../Pages/install/InstallApp"));

const routes = all_routes;

export const publicRoutes = [
  {
    path: routes.homeone,
    element: <HomeOne />,
    route: Route,
  },
  {
    path: routes.courseGrid,
    element: <CourseGrid />,
    route: Route,
  },
  {
    path: routes.courseList,
    element: <CourseList />,
    route: Route,
  },
  {
    path: routes.masterclass,
    element: <MasterclassPage />,
    route: Route,
  },
  {
    path: routes.courseCategory,
    element: <CourseCategory />,
    route: Route,
  },
  {
    path: `${routes.courseCategory}/:slug`,
    element: <CourseCategory />,
    route: Route,
  },
  {
    path: `${routes.courseWatch}/:courseSlug`,
    element: <SubscriptionGuard><CourseWatch /></SubscriptionGuard>,
    route: Route,
  },
  {
    // No shopping cart: old links land on the checkout.
    path: routes.courseCart,
    element: <Navigate to={routes.courseCheckout} replace />,
    route: Route,
  },
  {
    path: routes.courseCheckout,
    element: <CourseCheckout />,
    route: Route,
  },
  {
    path: routes.addNewCourse,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><AddNewCourse /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorDashboard,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorDashboard  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorProfile,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorProfile  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorCourse,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorCourse  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorAnnouncements,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorAnnouncements  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorAssignment,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorAssignment  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.studentsGrid,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><StudentGrid /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.studentsList,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><StudentList /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorQuiz,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorQuiz  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorQuizResult,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorQuizResult  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorCertificate,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorCertificate  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorEarning,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorEarning  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorMasterclassReservations,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorMasterclassReservations /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorStatements,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorStatement  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorMessage,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorMessage  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorChangePassword,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorChangePassoword  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorPlan,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorPlanSettings  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorSocialProfiles,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorSocialprofileSettings  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorLinkedAccounts,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorLinkedAccounts  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorNotification,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorNotification  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorIntegrations,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorIntegrations  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorWithdraw,
    // Old template withdraw form (no handler): the real payout flow is on the Earnings page.
    element: <Navigate to={routes.instructorsettings} replace />,
    route: Route,
  },
  {
    path: routes.instructorWishlist,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorWishlist /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorReviews,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorReviews /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorQuizAttempts,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorQuizResult /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorOrders,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorOrders /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorChat,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorMessage /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorReferral,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorReferral /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.courseDetails,
    element: <CourseDetails />,
    route: Route,
  },
  {
    path: `${routes.courseDetails}/:slug`,
    element: <CourseDetails />,
    route: Route,
  },
  {
    path: routes.studentDashboard,
    element: <SubscriptionGuard><StudentDashboard /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.blogGrid,
    element: <BlogGrid />,
    route: Route,
  },
  {
    path: routes.instructorGrid,
    element: <InstructorGrid />,
    route: Route,
  },
  {
    path: routes.instructorList,
    element: <RoleGuard allowedRoles={['ADMIN']}><InstructorList  /></RoleGuard>,
    route: Route,
  },
  {
    path: `${routes.instructorDetails}/:instructorId`,
    element: <InstructorDetails />,
    route: Route,
  },
  {
    path: routes.about_us,
    element: <AboutUs />,
    route: Route,
  },
  {
    path: routes.contactUs,
    element: <ContactUs />,
    route: Route,
  },
  {
    path: routes.becomeAnInstructor,
    element: <BecomeInstructor />,
    route: Route,
  },
  {
    path: routes.pricingPlan,
    element: <PricePlanning />,
    route: Route,
  },
  {
    path: routes.paymentCallback,
    element: <PaymentCallback />,
    route: Route,
  },
  {
    path: routes.FAQ,
    element: <Faq />,
    route: Route,
  },
  {
    path: routes.termsConditions,
    element: <TermsCondition />,
    route: Route,
  },
  {
    path: routes.privacyPolicy,
    element: <PrivacyPolicy />,
    route: Route,
  },
  {
    path: routes.studentProfile,
    element: <SubscriptionGuard><StudentProfile /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentCourses,
    element: <SubscriptionGuard><StudentCourse /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentCertificates,
    element: <SubscriptionGuard><StudentCertificates /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentWishlist,
    element: <SubscriptionGuard><StudentWishlist /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentReviews,
    element: <SubscriptionGuard><StudentReviews /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentQuiz,
    element: <SubscriptionGuard><StudentQuiz /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentOrderHistory,
    element: <SubscriptionGuard><StudentOrder /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentReferral,
    element: <SubscriptionGuard><StudentRefferal /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentMessage,
    element: <SubscriptionGuard><StudentMessage /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.instructorCourseGrid,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorCourseGrid  /></RoleGuard>,
    route: Route,
  },
  {
    path: `${routes.instructorCourseManage}/:courseId`,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><CourseManage /></RoleGuard>,
    route: Route,
  },
  {
    path: `${routes.instructorCourseTranslations}/:courseId`,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><CourseTranslations /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.studentsDetails,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><StudentsDetails /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorQA,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorQuizQuestions  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.studentTickets,
    element: <SubscriptionGuard><StudentTickets /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentSettings,
    element: <SubscriptionGuard><StudentSettings /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentChangePassword,
    element: <SubscriptionGuard><StudentChangePassword /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentSocialProfile,
    element: <SubscriptionGuard><StudentSocialProfile /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentLinkedAccounts,
    element: <SubscriptionGuard><StudentLinkedAccounts /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentNotification,
    element: <SubscriptionGuard><StudentNotification /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentBillingAddress,
    // Old template page with hard-coded addresses: redirect to profile settings.
    element: <Navigate to={routes.studentSettings} replace />,
    route: Route,
  },
  {
    path: routes.studentQuizQuestion,
    element: <SubscriptionGuard><StudentQuizQuestion /></SubscriptionGuard>,
    route: Route,
  },
  {
    path: routes.studentSubscription,
    element: <RoleGuard allowedRoles={['STUDENT']}><StudentSubscription /></RoleGuard>,
    route: Route,
  },
  {
    // Ebooks are a one-off purchase: an account is enough, no plan required.
    // Deliberately NOT wrapped in SubscriptionGuard.
    path: routes.ebooks,
    element: <EbooksPage />,
    route: Route,
  },
  {
    // The boutique: anyone can browse and order (cash on delivery), no account needed.
    path: routes.boutique,
    element: <BoutiquePage />,
    route: Route,
  },
  {
    path: routes.boutiqueProduct,
    element: <BoutiqueProduct />,
    route: Route,
  },
  {
    // Members' pastry tools: signed-in users; the pages lock themselves without a membership.
    path: routes.tools,
    element: <ProtectedRoute><ToolsPage /></ProtectedRoute>,
    route: Route,
  },
  {
    path: routes.toolCakeServings,
    element: <ProtectedRoute><CakeServingCalculator /></ProtectedRoute>,
    route: Route,
  },
  {
    path: routes.toolRecipeScaling,
    element: <ProtectedRoute><RecipeScaler /></ProtectedRoute>,
    route: Route,
  },
  {
    path: routes.toolGelatin,
    element: <ProtectedRoute><GelatinConverter /></ProtectedRoute>,
    route: Route,
  },
  {
    path: routes.business,
    element: <ProtectedRoute><MyBusiness /></ProtectedRoute>,
    route: Route,
  },
  {
    // The basket: several products, one delivery form, no account needed.
    path: routes.boutiqueBasket,
    element: <BoutiqueBasket />,
    route: Route,
  },
  {
    path: routes.boutiqueBrand,
    element: <BoutiqueProducts />,
    route: Route,
  },
  {
    path: routes.brandSpace,
    element: <RoleGuard allowedRoles={['BRAND', 'ADMIN']}><BrandSpace /></RoleGuard>,
    route: Route,
  },
  {
    // Premium lives: members book a seat; the server checks membership, seats and timing.
    path: routes.lives,
    element: <ProtectedRoute><LivesPage /></ProtectedRoute>,
    route: Route,
  },
  {
    path: routes.liveRoom,
    element: <ProtectedRoute><LiveRoomPage /></ProtectedRoute>,
    route: Route,
  },
  {
    // The New Year Cake Challenge: public page, actions need an account.
    path: routes.challenge,
    element: <ChallengePage />,
    route: Route,
  },
  {
    // The link in a guest's vote email: makes the vote count.
    path: routes.challengeVoteConfirm,
    element: <VoteConfirmPage />,
    route: Route,
  },
  {
    // One cake's own page: the link entrants share to bring in votes.
    path: routes.challengeCake,
    element: <CakePage />,
    route: Route,
  },
  {
    path: routes.ebookDetail,
    element: <EbookDetail />,
    route: Route,
  },
  {
    path: routes.ebookRead,
    element: <RoleGuard allowedRoles={['STUDENT', 'INSTRUCTOR', 'ADMIN']}><EbookReader /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.studentEbooks,
    element: <RoleGuard allowedRoles={['STUDENT', 'INSTRUCTOR', 'ADMIN']}><StudentEbooks /></RoleGuard>,
    route: Route,
  },
  {
    path: '/student/student-assignments',
    // Assignments belong to courses the student is enrolled in (Plan or a bought
    // masterclass). The backend already checks enrollment, so no subscription gate here.
    element: <RoleGuard allowedRoles={['STUDENT']}><StudentAssignment /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.instructorsettings,
    element: <RoleGuard allowedRoles={['INSTRUCTOR', 'ADMIN']}><InstructorProfileSettings  /></RoleGuard>,
    route: Route,
  },
  // Admin Routes
  {
    path: routes.adminDashboard,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminDashboard  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminUsers,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminUsers  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminCourses,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminCourses  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminPendingCourses,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminPendingCourses  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminCategories,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminCategories /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminTransactions,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminTransactions  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminUpdates,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminUpdates /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminInstagram,
    element: <RoleGuard allowedRoles={['ADMIN']}><SuperAdminOnly><AdminInstagram /></SuperAdminOnly></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminMessages,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminMessages /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminCaptures,
    element: <RoleGuard allowedRoles={['ADMIN']}><SuperAdminOnly><AdminCaptures /></SuperAdminOnly></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminBoutique,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminBoutique /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminPackOrders,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminPackOrders /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminPlatform,
    element: <RoleGuard allowedRoles={['ADMIN']}><SuperAdminOnly><AdminPlatform /></SuperAdminOnly></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminMonitoring,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminMonitoring /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminInvoices,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminInvoices /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminTickets,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminTickets  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminSettings,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminSettings  /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminAnalytics,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminAnalytics /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminSubscriptions,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminSubscriptions /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminReports,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminReports /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminLives,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminLives /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminChallenge,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminChallenge /></RoleGuard>,
    route: Route,
  },
  {
    path: routes.adminCoupons,
    element: <RoleGuard allowedRoles={['ADMIN']}><AdminCoupons /></RoleGuard>,
    route: Route,
  },
  {
    // The community lives on the blog-grid page; the old /community page is gone.
    path: routes.community,
    element: <Navigate to={routes.blogGrid} replace />,
    route: Route,
  },
  {
    // Member directory + leaderboard: signed-in members only
    path: routes.members,
    element: <ProtectedRoute><MembersPage /></ProtectedRoute>,
    route: Route,
  },
  {
    // Member profiles: signed-in members only
    path: routes.memberProfile,
    element: <ProtectedRoute><MemberProfilePage /></ProtectedRoute>,
    route: Route,
  },
  {
    path: routes.communityPost,
    element: <CommunityPostDetail />,
    route: Route,
  },
  {
    // Alias: notifications + shared links use /community/posts/:postId
    path: routes.communityPostDetail,
    element: <CommunityPostDetail />,
    route: Route,
  },
];

export const authRoutes = [
  {
    // The New Year box: its own full-screen page, open to everyone (order request form).
    path: routes.nouvelAn,
    element: <NouvelAn />,
    route: Route,
  },
  {
    path: routes.connect,
    element: <Connect />,
    route: Route,
  },
  {
    path: routes.install,
    element: <InstallApp />,
    route: Route,
  },
  {
    path: routes.login,
    element: <Login />,
    route: Route,
  },
  {
    path: routes.register,
    element: <Register />,
    route: Route,
  },
  {
    path: routes.verifyEmail,
    element: <VerifyEmail />,
    route: Route,
  },
  {
    path: routes.forgotpassword,
    element: <ForgortPassword />,
    route: Route,
  },
  {
    path: routes.resetPassword,
    element: <ResetPassword />,
    route: Route,
  },
  {
    path: routes.Error404,
    element: <Error404 />,
    route: Route,
  },
  {
    path: routes.Error500,
    element: <Error500 />,
    route: Route,
  },
  {
    // Catch-all: any unknown URL shows the 404 page.
    path: '*',
    element: <Error404 />,
    route: Route,
  },
];

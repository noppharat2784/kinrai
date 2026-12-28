import React, { useState, useEffect, useMemo } from 'react';
import {
  ShoppingBag,
  Bell,
  X,
  Sparkles,
  Volume2,
  VolumeX,
  QrCode,
  Utensils,
  Timer,
  ThumbsUp,
  Star,
  Store,
  Home,
  Search,
  ClipboardList,
  User as UserIcon,
  LayoutDashboard,
  PlusCircle,
  ChefHat,
  BarChart3,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { MenuItem, CartItem, Order, OrderStatus, Notification, SelectedOption, User, VoteOption, Promotion, Coupon } from './types';
import { FOOD_STALLS, MENU_ITEMS, INITIAL_VOTING_OPTIONS, INITIAL_PROMOTIONS } from './data';
import FoodSlotMachine from './components/FoodSlotMachine';
import TomorrowSpecialsVote from './components/TomorrowSpecialsVote';
import CanteenHeader from './components/CanteenHeader';
import MenuCard from './components/MenuCard';
import CustomizerModal, { NoteTranslationMeta } from './components/CustomizerModal';
import CartDrawer from './components/CartDrawer';
import OrderTracker from './components/OrderTracker';
import VendorView from './components/VendorView';
import { VendorSectionTab } from './components/VendorReservationDashboard';
import LoginModal from './components/LoginModal';
import PointsRewardsDashboard from './components/PointsRewardsDashboard';
import PromotionsPanel from './components/PromotionsPanel';
import AiMealAssistant from './components/AiMealAssistant';
import StudentReservationBoard from './components/StudentReservationBoard';
import DemoOperatorDrawer from './components/DemoOperatorDrawer';
import {
  EnrichedOfferWithSlots,
  V6DemoScenarioId,
  V6Reservation,
  VendorNotificationEvent,
} from './domain/v6Types';
import { formatBaht } from './domain/v6Reservation';
import { DEFAULT_DEMO_SERVICE_DATE } from './domain/date';
import {
  cancelV6Reservation,
  fetchV6Meta,
  fetchV6Notifications,
  fetchV6StudentOffers,
  fetchV6UserReservations,
} from './utils/v6Client';
import { playNotificationSound } from './utils/audio';
import { Language, useTranslation } from './utils/lang';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const prototype = Object.getPrototypeOf(value);
    if (prototype === Object.prototype || prototype === null) {
      const cleaned: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (v !== undefined) {
          cleaned[k] = stripUndefined(v);
        }
      }
      return cleaned as T;
    }
  }
  return value;
}

const ADMIN_EMAIL = 'kirati_san@vu.ac.th';

export default function App() {
  // Language State
  const [language, setLanguage] = useState<Language>(() => {
    return (localStorage.getItem('vu_canteen_language') as Language) || 'th';
  });

  const { t, translateData } = useTranslation(language);

  const handleLanguageChange = (lang: Language) => {
    setLanguage(lang);
    localStorage.setItem('vu_canteen_language', lang);
  };

  // User Authentication & Admin State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isAdminUser, setIsAdminUser] = useState<boolean>(false);
  const [userVotedOptionIds, setUserVotedOptionIds] = useState<Record<string, boolean>>({});
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [isPointsDrawerOpen, setIsPointsDrawerOpen] = useState<boolean>(false);

  // Navigation & View States
  const [currentView, setCurrentView] = useState<'student' | 'chef'>('student');
  const [activeTrackerView, setActiveTrackerView] = useState<boolean>(false);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState<boolean>(false);

  // Competition Demo Mode (V6.1 Presentation Edition, isolated synthetic_demo repository)
  const [competitionDemoMode, setCompetitionDemoMode] = useState<boolean>(true);
  const [activeScenarioId, setActiveScenarioId] = useState<V6DemoScenarioId>('scenario_a');
  const [v6ServiceDate, setV6ServiceDate] = useState<string>(DEFAULT_DEMO_SERVICE_DATE);
  const [v6Offers, setV6Offers] = useState<EnrichedOfferWithSlots[]>([]);
  const [isLoadingV6Offers, setIsLoadingV6Offers] = useState<boolean>(false);
  const [v6Reservations, setV6Reservations] = useState<V6Reservation[]>([]);
  const [v6Notifications, setV6Notifications] = useState<VendorNotificationEvent[]>([]);
  const [activeV6ReservationId, setActiveV6ReservationId] = useState<string | null>(null);
  const [selectedV6DraftSlot, setSelectedV6DraftSlot] = useState<{
    offerId: string;
    slotId: string;
  } | null>(null);
  const [cancellingV6Id, setCancellingV6Id] = useState<string | null>(null);

  // V6.1 Presentation Navigation States
  const [studentTab, setStudentTab] = useState<'home' | 'discover' | 'reservations' | 'profile'>('home');
  const [vendorTab, setVendorTab] = useState<VendorSectionTab>('today');
  const [showLegacyVendorWorkspace, setShowLegacyVendorWorkspace] = useState<boolean>(false);
  const [demoEpoch, setDemoEpoch] = useState<number>(0);

  // Legacy Full Sandbox Navigation States
  const [mobileTab, setMobileTab] = useState<'home' | 'gacha' | 'vote' | 'tracker' | 'chef'>('home');

  const selectMobileTab = (tab: 'home' | 'gacha' | 'vote' | 'tracker' | 'chef') => {
    setMobileTab(tab);
    if (tab === 'chef') {
      setCurrentView('chef');
    } else {
      setCurrentView('student');
      if (tab === 'tracker') {
        setActiveTrackerView(true);
      } else {
        setActiveTrackerView(false);
      }
    }
  };

  // Filter & Cart States
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStallId, setSelectedStallId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('ทั้งหมด');
  const [menuViewMode, setMenuViewMode] = useState<'grid' | 'list'>('list');

  const v6UserId = currentUser?.id || 'demo_student_vu';

  const refreshV6DemoData = React.useCallback(async () => {
    setIsLoadingV6Offers(true);
    try {
      const meta = await fetchV6Meta();
      setActiveScenarioId(meta.activeScenarioId);
      const activeDate = meta.activeDemoServiceDate;
      setV6ServiceDate(activeDate);
      const [offersRes, resList, notifRes] = await Promise.all([
        fetchV6StudentOffers({
          serviceDate: activeDate,
          userId: v6UserId,
          datasetMode: 'synthetic_demo',
        }),
        fetchV6UserReservations({
          userId: v6UserId,
          datasetMode: 'synthetic_demo',
        }),
        fetchV6Notifications(v6UserId),
      ]);
      setV6Offers(offersRes.offers);
      setV6Reservations(resList.reservations);
      setV6Notifications(notifRes.notifications);
    } catch (err) {
      console.warn('Failed to refresh V6 demo offers/reservations:', err);
    } finally {
      setIsLoadingV6Offers(false);
    }
  }, [v6UserId]);

  useEffect(() => {
    if (competitionDemoMode) {
      void refreshV6DemoData();
    }
  }, [competitionDemoMode, refreshV6DemoData, studentTab, currentView, vendorTab]);

  // Core Data States
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [selectedMenuItem, setSelectedMenuItem] = useState<MenuItem | null>(null);

  // Stateful Promotions List
  const [promotions, setPromotions] = useState<Promotion[]>(INITIAL_PROMOTIONS);

  // Stateful Menu Items (with live stock management)
  const [menuItems, setMenuItems] = useState<MenuItem[]>(() =>
    MENU_ITEMS.map((item) => ({
      ...item,
      stock: item.stock !== undefined ? item.stock : 15,
      maxStock: item.maxStock !== undefined ? item.maxStock : 20,
    }))
  );

  // Demand-driven Voting
  const [votingOptions, setVotingOptions] = useState<VoteOption[]>(INITIAL_VOTING_OPTIONS);

  // Custom Settings
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [activeToast, setActiveToast] = useState<Notification | null>(null);

  // Load notifications and activeOrderId from localStorage on mount
  useEffect(() => {
    const savedNotifications = localStorage.getItem('vu_canteen_notifications');
    const savedActiveOrderId = localStorage.getItem('vu_canteen_active_order_id');
    if (savedNotifications) {
      try {
        setNotifications(JSON.parse(savedNotifications));
      } catch (e) {
        console.error('Failed to parse notifications', e);
      }
    }
    if (savedActiveOrderId) {
      setActiveOrderId(savedActiveOrderId);
    }
  }, []);

  const saveNotifications = (updatedNotifications: Notification[]) => {
    setNotifications(updatedNotifications);
    localStorage.setItem('vu_canteen_notifications', JSON.stringify(updatedNotifications));
  };

  const saveActiveOrderId = (id: string | null) => {
    setActiveOrderId(id);
    if (id) {
      localStorage.setItem('vu_canteen_active_order_id', id);
    } else {
      localStorage.removeItem('vu_canteen_active_order_id');
    }
  };

  // Firebase Auth listener & Firestore User Profile sync
  useEffect(() => {
    let unsubscribeUserDoc: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubscribeUserDoc) {
        unsubscribeUserDoc();
        unsubscribeUserDoc = null;
      }

      if (!firebaseUser) {
        setCurrentUser(null);
        setIsAdminUser(false);
        setOrders([]);
        setUserVotedOptionIds({});
        setMenuItems(
          MENU_ITEMS.map((item) => ({
            ...item,
            stock: item.stock !== undefined ? item.stock : 15,
            maxStock: item.maxStock !== undefined ? item.maxStock : 20,
          }))
        );
        setVotingOptions(INITIAL_VOTING_OPTIONS);
        setPromotions(INITIAL_PROMOTIONS);
        setAuthReady(true);
        return;
      }

      let adminStatus = Boolean(firebaseUser.email === ADMIN_EMAIL && firebaseUser.emailVerified);
      if (!adminStatus) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
          if (adminSnap.exists() && adminSnap.data()?.role === 'admin') {
            adminStatus = true;
          }
        } catch {
          adminStatus = false;
        }
      }
      setIsAdminUser(adminStatus);

      const userRef = doc(db, 'users', firebaseUser.uid);
      unsubscribeUserDoc = onSnapshot(
        userRef,
        async (snap) => {
          if (!snap.exists()) {
            const initialRole = firebaseUser.email?.endsWith('@vu.ac.th') ? 'student' : 'guest';
            const newProfilePayload = {
              uid: firebaseUser.uid,
              name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'VU Member',
              email: firebaseUser.email || '',
              role: initialRole,
              balance: 500,
              points: 100,
              avatar:
                firebaseUser.photoURL ||
                'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
              coupons: [],
              claimedPromoIds: [],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            try {
              await setDoc(userRef, newProfilePayload);
            } catch (err) {
              handleFirestoreError(err, OperationType.CREATE, `users/${firebaseUser.uid}`);
            }
            return;
          }

          const data = snap.data();
          setCurrentUser({
            id: firebaseUser.uid,
            name: String(data.name || firebaseUser.displayName || 'VU Member'),
            email: String(data.email || firebaseUser.email || ''),
            role: (data.role as User['role']) || 'student',
            studentId: data.studentId ? String(data.studentId) : undefined,
            balance: Number(data.balance ?? 500),
            points: Number(data.points ?? 100),
            avatar: String(
              data.avatar ||
                firebaseUser.photoURL ||
                'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
            ),
            coupons: Array.isArray(data.coupons) ? data.coupons : [],
            claimedPromoIds: Array.isArray(data.claimedPromoIds) ? data.claimedPromoIds : [],
            dailyPointsClaimedDate: data.dailyPointsClaimedDate ? String(data.dailyPointsClaimedDate) : undefined,
          });
          setAuthReady(true);
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
        }
      );
    });

    return () => {
      if (unsubscribeUserDoc) unsubscribeUserDoc();
      unsubscribeAuth();
    };
  }, []);

  // Real-time Firestore collections sync (only when authReady and user is authenticated)
  useEffect(() => {
    const firebaseUser = auth.currentUser;
    if (!authReady || !firebaseUser) return;

    const unsubMenu = onSnapshot(
      collection(db, 'menuItems'),
      async (snap) => {
        if (snap.empty) {
          if (isAdminUser) {
            try {
              const batch = writeBatch(db);
              MENU_ITEMS.forEach((item) => {
                const payload = stripUndefined({
                  ...item,
                  stock: item.stock !== undefined ? item.stock : 15,
                  maxStock: item.maxStock !== undefined ? item.maxStock : 20,
                  updatedAt: serverTimestamp(),
                });
                batch.set(doc(db, 'menuItems', item.id), payload);
              });
              await batch.commit();
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, 'menuItems');
            }
          }
          return;
        }
        const loaded = snap.docs.map((d) => d.data() as MenuItem);
        loaded.sort((a, b) => a.id.localeCompare(b.id));
        setMenuItems(loaded);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'menuItems');
      }
    );

    const unsubPromos = onSnapshot(
      collection(db, 'promotions'),
      async (snap) => {
        if (snap.empty) {
          if (isAdminUser) {
            try {
              const batch = writeBatch(db);
              INITIAL_PROMOTIONS.forEach((promo) => {
                batch.set(
                  doc(db, 'promotions', promo.id),
                  stripUndefined({
                    ...promo,
                    claimedBy: [],
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  })
                );
              });
              await batch.commit();
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, 'promotions');
            }
          }
          return;
        }
        const loaded = snap.docs.map((d) => d.data() as Promotion);
        loaded.sort((a, b) => b.id.localeCompare(a.id));
        setPromotions(loaded);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'promotions');
      }
    );

    const unsubVotes = onSnapshot(
      collection(db, 'votingOptions'),
      async (snap) => {
        if (snap.empty) {
          if (isAdminUser) {
            try {
              const batch = writeBatch(db);
              INITIAL_VOTING_OPTIONS.forEach((opt) => {
                batch.set(
                  doc(db, 'votingOptions', opt.id),
                  stripUndefined({
                    ...opt,
                    votedUsers: [],
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  })
                );
              });
              await batch.commit();
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, 'votingOptions');
            }
          }
          return;
        }
        const loaded = snap.docs.map((d) => {
          const data = d.data() as VoteOption;
          return {
            ...data,
            votedUsers: [],
          };
        });
        setVotingOptions(loaded);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'votingOptions');
      }
    );

    const ordersQuery = isAdminUser
      ? collection(db, 'orders')
      : query(collection(db, 'orders'), where('userId', '==', firebaseUser.uid));

    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        const loaded = snap.docs.map((d) => d.data() as Order);
        loaded.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setOrders(loaded);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    );

    return () => {
      unsubMenu();
      unsubPromos();
      unsubVotes();
      unsubOrders();
    };
  }, [authReady, currentUser?.id, isAdminUser]);

  // Listen to current user's individual vote receipts (no PII stored on votingOptions docs)
  const votingOptionIdsKey = useMemo(
    () => votingOptions.map((o) => o.id).sort().join(','),
    [votingOptions]
  );

  useEffect(() => {
    const firebaseUser = auth.currentUser;
    if (!authReady || !firebaseUser || !votingOptionIdsKey) {
      setUserVotedOptionIds({});
      return;
    }

    const ids = votingOptionIdsKey.split(',').filter(Boolean);
    const unsubs = ids.map((optionId) =>
      onSnapshot(
        doc(db, 'votingOptions', optionId, 'votes', firebaseUser.uid),
        (snap) => {
          setUserVotedOptionIds((prev) => ({
            ...prev,
            [optionId]: snap.exists(),
          }));
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `votingOptions/${optionId}/votes/${firebaseUser.uid}`);
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, currentUser?.id, votingOptionIdsKey]);

  const hydratedVotingOptions = useMemo(() => {
    const uid = currentUser?.id;
    return votingOptions.map((opt) => ({
      ...opt,
      votedUsers: uid && userVotedOptionIds[opt.id] ? [uid] : opt.votedUsers || [],
    }));
  }, [votingOptions, userVotedOptionIds, currentUser?.id]);

  // Profile Update & Logout Handlers
  const handleUpdateUserProfile = async (updates: Partial<User>) => {
    if (!currentUser) return;
    try {
      await updateDoc(
        doc(db, 'users', currentUser.id),
        stripUndefined({
          ...updates,
          updatedAt: serverTimestamp(),
        })
      );
      triggerSound('success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.id}`);
    }
  };

  const handleLogout = async () => {
    if (!currentUser) return;
    const oldName = currentUser.name;
    try {
      await signOut(auth);
      triggerSound('alert');
      const logoutNotif: Notification = {
        id: `notif_logout_${Date.now()}`,
        title: language === 'th' ? 'ออกจากระบบเรียบร้อย 🔒' : language === 'zh' ? '已安全退出 🔒' : 'Signed Out Successfully 🔒',
        message:
          language === 'th'
            ? `ออกจากบัญชีคุณ ${oldName} สำเร็จแล้ว`
            : language === 'zh'
            ? `已安全退出 ${oldName} 的账户`
            : `Successfully logged out of ${oldName}'s account.`,
        timestamp: new Date().toISOString(),
        type: 'info',
        read: false,
      };
      saveNotifications([logoutNotif, ...notifications]);
      setActiveToast(logoutNotif);
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  const deductBalance = (amount: number): boolean => {
    if (!currentUser) return false;
    if (currentUser.balance < amount) return false;

    const userId = currentUser.id;
    void runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', userId);
      const snap = await tx.get(userRef);
      if (!snap.exists()) return;
      const currentBal = Number(snap.data().balance) || 0;
      if (currentBal >= amount) {
        tx.update(userRef, {
          balance: Number((currentBal - amount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }
    }).catch((err) => {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    });
    return true;
  };

  // Trigger Sound with check
  const triggerSound = (type: 'success' | 'alert' | 'cooking' | 'ready') => {
    if (soundEnabled) {
      playNotificationSound(type);
    }
  };

  // Auto-dismiss Toast notifications
  useEffect(() => {
    if (activeToast) {
      const timer = setTimeout(() => {
        setActiveToast(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [activeToast]);

  // Compute Categories from items
  const categoriesList = useMemo(() => {
    const list = Array.from(new Set(menuItems.map((item) => item.category)));
    list.sort((a: string, b: string) => {
      return translateData(a).localeCompare(translateData(b), language === 'th' ? 'th' : 'en');
    });
    return ['ทั้งหมด', ...list];
  }, [menuItems, language, translateData]);

  // Filter food items based on category, search, and selected stall
  const filteredMenuItems = useMemo(() => {
    const filtered = menuItems.filter((item) => {
      const matchesSearch =
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.stallName.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory = selectedCategory === 'ทั้งหมด' || item.category === selectedCategory;

      let matchesStall = true;
      if (selectedStallId) {
        const stall = FOOD_STALLS.find((s) => s.id === selectedStallId);
        matchesStall = stall ? item.stallName === stall.name : true;
      }

      return matchesSearch && matchesCategory && matchesStall;
    });

    // Sort alphabetically by translated item name
    return filtered.sort((a, b) => {
      const nameA = translateData(a.name);
      const nameB = translateData(b.name);
      return nameA.localeCompare(nameB, language === 'th' ? 'th' : 'en');
    });
  }, [searchQuery, selectedCategory, selectedStallId, menuItems, language, translateData]);

  // Retrieve current active order
  const currentActiveOrder = useMemo(() => {
    if (!activeOrderId) return null;
    return orders.find((o) => o.id === activeOrderId) || null;
  }, [orders, activeOrderId]);

  // Handle Cart Operations
  const handleAddToCart = (
    item: MenuItem,
    quantity: number,
    options: SelectedOption[],
    notes: string,
    translationMeta?: NoteTranslationMeta
  ) => {
    // Generate a unique ID for this cart item combination (item ID + chosen options names)
    const optionsKey = options
      .map((o) => o.name)
      .sort()
      .join('-');
    const cartItemId = `${item.id}-${optionsKey}-${notes ? encodeURIComponent(notes) : 'no-notes'}`;

    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex((ci) => ci.id === cartItemId);
      if (existingIndex > -1) {
        const updated = [...prevCart];
        updated[existingIndex].quantity += quantity;
        if (translationMeta?.translatedNote && !updated[existingIndex].translatedNote) {
          updated[existingIndex] = {
            ...updated[existingIndex],
            translatedNote: translationMeta.translatedNote,
            noteLanguage: translationMeta.noteLanguage,
            noteAllergenAlert: translationMeta.noteAllergenAlert,
          };
        }
        return updated;
      } else {
        return [
          ...prevCart,
          {
            id: cartItemId,
            menuItem: item,
            quantity,
            notes,
            translatedNote: translationMeta?.translatedNote,
            noteLanguage: translationMeta?.noteLanguage,
            noteAllergenAlert: translationMeta?.noteAllergenAlert,
            selectedOptions: options
          }
        ];
      }
    });

    // Simple toast response
    const toastNotif: Notification = {
      id: `toast-${Date.now()}`,
      title: language === 'th' ? 'เพิ่มลงตะกร้าแล้ว' : language === 'zh' ? '已成功添加到购物车！' : 'Added to Cart!',
      message: language === 'th' ? `เพิ่ม ${translateData(item.name)} x${quantity} เรียบร้อยแล้ว` : 
               language === 'zh' ? `已添加 ${translateData(item.name)} x${quantity}` : 
               `Added ${translateData(item.name)} x${quantity} to your cart.`,
      timestamp: new Date().toISOString(),
      type: 'info',
      read: true
    };
    setActiveToast(toastNotif);
    triggerSound('alert');
  };

  const handleRemoveFromCart = (cartItemId: string) => {
    setCart((prev) => prev.filter((ci) => ci.id !== cartItemId));
  };

  // Checkout (Full Sandbox Firestore PromptPay flow)
  const handleCheckout = async (
    deliveryType: 'pickup' | 'delivery' = 'pickup',
    deliveryLocation?: string,
    deliveryFee: number = 0,
    appliedCouponId?: string,
    pointsUsed?: number
  ) => {
    if (cart.length === 0) return;

    if (!currentUser) {
      setIsLoginModalOpen(true);
      const loginPromptNotif: Notification = {
        id: `notif_login_req_${Date.now()}`,
        title: language === 'th' ? 'กรุณาเข้าสู่ระบบก่อนสั่งซื้อ 🔑' : 'Please Sign In to Order 🔑',
        message:
          language === 'th'
            ? 'เข้าสู่ระบบด้วย Google เพื่อบันทึกออเดอร์และติดตามคิวแบบเรียลไทม์บนฐานข้อมูลกลาง'
            : 'Sign in with Google to persist your order and track kitchen queue in real time.',
        timestamp: new Date().toISOString(),
        type: 'warning',
        read: false,
      };
      setActiveToast(loginPromptNotif);
      return;
    }

    const itemsAmount = cart.reduce((sum, item) => {
      const basePrice = item.menuItem.price;
      const optionsPrice = item.selectedOptions.reduce((oSum, opt) => oSum + opt.price, 0);
      return sum + (basePrice + optionsPrice) * item.quantity;
    }, 0);

    const subtotal = itemsAmount + deliveryFee;
    let couponDiscount = 0;

    if (appliedCouponId && currentUser.coupons) {
      const found = currentUser.coupons.find((c) => c.id === appliedCouponId && !c.used);
      if (found) couponDiscount = found.value;
    }

    const finalPointsUsed = Math.max(0, Math.round(pointsUsed || 0));
    const pointsDiscount = finalPointsUsed / 10;
    const totalAmount = Math.max(0, subtotal - couponDiscount - pointsDiscount);

    const stallName = cart[0]?.menuItem.stallName || 'โรงอาหาร VU';
    const queueNum = `VU-${Math.floor(100 + Math.random() * 900)}`;
    const orderId = `order_${Date.now()}`;

    const newOrder: Order = {
      id: orderId,
      userId: currentUser.id,
      queueNumber: queueNum,
      items: [...cart],
      totalAmount,
      status: 'pending',
      paymentStatus: 'pending_payment',
      createdAt: new Date().toISOString(),
      stallName,
      deliveryType,
      deliveryLocation,
      deliveryFee,
    };

    try {
      await setDoc(
        doc(db, 'orders', orderId),
        stripUndefined({
          ...newOrder,
          updatedAt: serverTimestamp(),
        })
      );

      if (appliedCouponId || finalPointsUsed > 0) {
        await runTransaction(db, async (tx) => {
          const userRef = doc(db, 'users', currentUser.id);
          const snap = await tx.get(userRef);
          if (!snap.exists()) return;
          const uData = snap.data();
          const uCoupons: Coupon[] = Array.isArray(uData.coupons) ? [...uData.coupons] : [];
          const nextCoupons = appliedCouponId
            ? uCoupons.map((c) => (c.id === appliedCouponId ? { ...c, used: true } : c))
            : uCoupons;
          const nextPoints = Math.max(0, Math.round((Number(uData.points) || 0) - finalPointsUsed));
          tx.update(userRef, {
            points: nextPoints,
            coupons: nextCoupons,
            updatedAt: serverTimestamp(),
          });
        });
      }

      saveActiveOrderId(orderId);
      setCart([]);
      setIsCartOpen(false);
      setActiveTrackerView(true);
      setMobileTab('tracker');
      triggerSound('alert');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
    }
  };

  // Simulates scanning PromptPay QR Code and paying
  const handleSimulatePayment = async (orderId: string) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return;

    try {
      await updateDoc(doc(db, 'orders', orderId), {
        paymentStatus: 'paid',
        paymentTime: new Date().toISOString(),
        status: 'pending',
        updatedAt: serverTimestamp(),
      });

      // Deduct stock levels in Firestore menuItems
      for (const orderedItem of targetOrder.items) {
        const menuRef = doc(db, 'menuItems', orderedItem.menuItem.id);
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(menuRef);
          if (!snap.exists()) return;
          const currentStock = Number(snap.data().stock ?? 10);
          const newStock = Math.max(0, currentStock - orderedItem.quantity);
          if (newStock < currentStock) {
            tx.update(menuRef, {
              stock: newStock,
              available: newStock > 0,
              updatedAt: serverTimestamp(),
            });
          }
        });
      }

      triggerSound('success');

      const newNotif: Notification = {
        id: `notif_${Date.now()}`,
        title: language === 'th' ? 'ชำระเงินสำเร็จ 🟢' : language === 'zh' ? '账单支付成功 🟢' : 'Payment Successful 🟢',
        message:
          language === 'th'
            ? `ชำระเงิน ฿${targetOrder.totalAmount} สำหรับคิว ${targetOrder.queueNumber} เรียบร้อยแล้ว ร้านค้าได้รับรายการของคุณแล้ว!`
            : language === 'zh'
            ? `成功支付 ฿${targetOrder.totalAmount}，排队号 ${targetOrder.queueNumber}。后厨已接单！`
            : `Successfully paid ฿${targetOrder.totalAmount} for queue ${targetOrder.queueNumber}. The stall has received your order!`,
        timestamp: new Date().toISOString(),
        type: 'success',
        read: false,
        orderId,
      };

      let newPointsNotif: Notification | null = null;
      if (currentUser) {
        const pointsEarned = Math.floor(targetOrder.totalAmount * 0.1);
        if (pointsEarned > 0) {
          await runTransaction(db, async (tx) => {
            const userRef = doc(db, 'users', currentUser.id);
            const snap = await tx.get(userRef);
            if (!snap.exists()) return;
            const currentPts = Number(snap.data().points || 0);
            tx.update(userRef, {
              points: Math.round(currentPts + pointsEarned),
              updatedAt: serverTimestamp(),
            });
          });

          newPointsNotif = {
            id: `notif_pts_${Date.now()}`,
            title: language === 'th' ? 'ได้รับแต้มสะสมใหม่! 🌟' : language === 'zh' ? '获得会员积分！🌟' : 'Loyalty Points Earned! 🌟',
            message:
              language === 'th'
                ? `ยินดีด้วย! คุณได้รับแต้มสะสม +${pointsEarned} คะแนน จากการชำระเงินครั้งนี้`
                : language === 'zh'
                ? `恭喜！成功支付获得 +${pointsEarned} 积分奖励！`
                : `Congratulations! You earned +${pointsEarned} loyalty points from this purchase!`,
            timestamp: new Date().toISOString(),
            type: 'success',
            read: false,
          };
        }
      }

      const nextNotifications = newPointsNotif ? [newPointsNotif, newNotif, ...notifications] : [newNotif, ...notifications];
      saveNotifications(nextNotifications);
      setActiveToast(newNotif);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  // Cancels a pending order before chef starts cooking
  const handleCancelOrder = async (orderId: string) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      saveActiveOrderId(null);

      const cancelNotif: Notification = {
        id: `notif_${Date.now()}`,
        title: language === 'th' ? 'ยกเลิกคำสั่งซื้อแล้ว 🔴' : language === 'zh' ? '订单已取消 🔴' : 'Order Cancelled 🔴',
        message:
          language === 'th'
            ? 'คำสั่งซื้อของคุณถูกยกเลิกเรียบร้อยแล้ว'
            : language === 'zh'
            ? '您的订单已被取消。'
            : 'Your order has been cancelled.',
        timestamp: new Date().toISOString(),
        type: 'warning',
        read: false,
      };
      saveNotifications([cancelNotif, ...notifications]);
      setActiveToast(cancelNotif);
      triggerSound('alert');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleCancelV6Reservation = async (reservationId: string) => {
    setCancellingV6Id(reservationId);
    try {
      const res = await cancelV6Reservation({
        reservationId,
        actorUserId: v6UserId,
      });
      await refreshV6DemoData();
      triggerSound('alert');
      const cancelNotif: Notification = {
        id: `notif_v6_cancel_${Date.now()}`,
        title: `ยกเลิกการจอง ${res.reservation.referenceCode} แล้ว`,
        message: `คืนโควตากลับเข้าสู่รอบเวลา ${res.slot.label} น. เรียบร้อย (ว่าง ${res.slot.availableQty}/${res.slot.quota} ที่)`,
        timestamp: new Date().toISOString(),
        type: 'warning',
        read: false,
      };
      saveNotifications([cancelNotif, ...notifications]);
      setActiveToast(cancelNotif);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถยกเลิกรายการจองได้';
      const errNotif: Notification = {
        id: `notif_v6_cancel_err_${Date.now()}`,
        title: 'ไม่สามารถยกเลิกได้',
        message: msg,
        timestamp: new Date().toISOString(),
        type: 'warning',
        read: false,
      };
      setActiveToast(errNotif);
    } finally {
      setCancellingV6Id(null);
    }
  };

  // Customer marks the food as picked up / completed
  const handleSimulatePickup = async (orderId: string) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: 'completed',
        updatedAt: serverTimestamp(),
      });
      saveActiveOrderId(null);

      const pickupNotif: Notification = {
        id: `notif_${Date.now()}`,
        title: language === 'th' ? 'ได้รับอาหารเรียบร้อยแล้ว 🍽️' : language === 'zh' ? '成功取餐 🍽️' : 'Food Picked Up 🍽️',
        message:
          language === 'th'
            ? 'ขอบคุณที่ใช้บริการ KINRAI @ VU โรงอาหารมหาวิทยาลัยวงษ์ชวลิตกุล ขอให้ทานให้อร่อยนะ!'
            : language === 'zh'
            ? '感谢您光临 KINRAI @ VU，祝您用餐愉快！'
            : 'Thank you for dining at KINRAI @ VU. Enjoy your meal!',
        timestamp: new Date().toISOString(),
        type: 'success',
        read: false,
      };
      saveNotifications([pickupNotif, ...notifications]);
      setActiveToast(pickupNotif);
      triggerSound('success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  // Chef Console / Vendor View updates status of order
  const handleChefUpdateStatus = async (orderId: string, status: OrderStatus) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status,
        updatedAt: serverTimestamp(),
      });

      if (status === 'cooking') {
        triggerSound('cooking');
        const cookNotif: Notification = {
          id: `notif_${Date.now()}`,
          title: language === 'th' ? 'เริ่มทำอาหารแล้ว 🔥' : language === 'zh' ? '后厨开始制作 🔥' : 'Cooking Begun 🔥',
          message:
            language === 'th'
              ? `ร้านค้าเริ่มปรุงอาหารคิว ${targetOrder?.queueNumber} (${translateData(targetOrder?.items[0]?.menuItem.name || '')}) เรียบร้อยแล้ว`
              : language === 'zh'
              ? `商家已开始烹制您的排队号 ${targetOrder?.queueNumber} (${translateData(targetOrder?.items[0]?.menuItem.name || '')})。`
              : `The stall has started cooking queue ${targetOrder?.queueNumber} (${translateData(targetOrder?.items[0]?.menuItem.name || '')}).`,
          timestamp: new Date().toISOString(),
          type: 'info',
          read: false,
          orderId,
        };
        saveNotifications([cookNotif, ...notifications]);
        setActiveToast(cookNotif);
      } else if (status === 'ready') {
        triggerSound('ready');
        const readyNotif: Notification = {
          id: `notif_${Date.now()}`,
          title: language === 'th' ? 'ปรุงอาหารเสร็จสิ้น! 🔔' : language === 'zh' ? '菜品烹饪完成！🔔' : 'Food is Ready! 🔔',
          message:
            language === 'th'
              ? `กรุณามารับอาหารร้อนๆ คิว ${targetOrder?.queueNumber} ที่ช่องรับอาหารของร้านค้าทันที`
              : language === 'zh'
              ? `您的排队号为 ${targetOrder?.queueNumber} 的热腾腾餐点已出锅，请前往窗口领取。`
              : `Your hot food is ready for queue ${targetOrder?.queueNumber}! Please collect it at the counter.`,
          timestamp: new Date().toISOString(),
          type: 'success',
          read: false,
          orderId,
        };
        saveNotifications([readyNotif, ...notifications]);
        setActiveToast(readyNotif);
      } else if (status === 'completed') {
        triggerSound('success');
        if (activeOrderId === orderId) {
          saveActiveOrderId(null);
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  // Persist AI note translation onto an order item in Firestore
  const handleSaveOrderNoteTranslation = async (
    orderId: string,
    cartItemId: string,
    translatedNote: string,
    noteLanguage: string,
    noteAllergenAlert: string
  ) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return;
    const updatedItems = targetOrder.items.map((ci) =>
      ci.id === cartItemId
        ? {
            ...ci,
            translatedNote,
            noteLanguage,
            noteAllergenAlert: noteAllergenAlert || undefined,
          }
        : ci
    );

    try {
      await updateDoc(
        doc(db, 'orders', orderId),
        stripUndefined({
          items: updatedItems,
          updatedAt: serverTimestamp(),
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  // Simulates a student placing a random order from vendor/chef console
  const handleSimulateIncomingOrder = async (menuItem: MenuItem, customNote?: string) => {
    if (!currentUser) {
      setIsLoginModalOpen(true);
      return;
    }

    const queueNum = `VU-${Math.floor(100 + Math.random() * 900)}`;
    const newOrderId = `order_${Date.now()}`;
    const newCartItemId = `ci_${Date.now()}`;
    const noteText = customNote ?? 'จำลองระบบออเดอร์ด่วน';

    const randomOrder: Order = {
      id: newOrderId,
      userId: currentUser.id,
      queueNumber: queueNum,
      items: [
        {
          id: newCartItemId,
          menuItem,
          quantity: 1,
          notes: noteText,
          selectedOptions: [],
        },
      ],
      totalAmount: menuItem.price,
      status: 'pending',
      paymentStatus: 'paid',
      createdAt: new Date().toISOString(),
      stallName: menuItem.stallName,
      isSimulated: true,
    };

    try {
      await setDoc(
        doc(db, 'orders', newOrderId),
        stripUndefined({
          ...randomOrder,
          updatedAt: serverTimestamp(),
        })
      );

      await runTransaction(db, async (tx) => {
        const menuRef = doc(db, 'menuItems', menuItem.id);
        const snap = await tx.get(menuRef);
        if (!snap.exists()) return;
        const currentStock = Number(snap.data().stock ?? 10);
        const newStock = Math.max(0, currentStock - 1);
        if (newStock < currentStock) {
          tx.update(menuRef, {
            stock: newStock,
            available: newStock > 0,
            updatedAt: serverTimestamp(),
          });
        }
      });

      triggerSound('alert');
      const incomingNotif: Notification = {
        id: `notif_${Date.now()}`,
        title: language === 'th' ? 'คำสั่งซื้อจองใหม่เข้าระบบ 🍲' : language === 'zh' ? '收到新外卖预约订单 🍲' : 'New Incoming Reservation 🍲',
        message:
          language === 'th'
            ? `นักศึกษาส่งจองคิว ${queueNum}: ${translateData(menuItem.name)} ที่ร้านของคุณ ชำระผ่าน QR แล้ว!`
            : language === 'zh'
            ? `学生提交了排队号 ${queueNum}: ${translateData(menuItem.name)} 的订单，已扫码完成支付！`
            : `A student submitted reservation queue ${queueNum}: ${translateData(menuItem.name)}. Paid via QR!`,
        timestamp: new Date().toISOString(),
        type: 'info',
        read: false,
      };
      saveNotifications([incomingNotif, ...notifications]);
      setActiveToast(incomingNotif);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `orders/${newOrderId}`);
    }
  };

  // Promotion Management Handlers (Admin/Vendor)
  const handleBroadcastPromotion = async (newPromo: Promotion) => {
    try {
      await setDoc(
        doc(db, 'promotions', newPromo.id),
        stripUndefined({
          ...newPromo,
          claimedBy: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      if (soundEnabled) {
        playNotificationSound('alert');
      }

      const promoNotification: Notification = {
        id: `notif_${Date.now()}`,
        title: language === 'th' ? `📢 โปรเด็ดด่วน: ${newPromo.title}` : `📢 Promo Alert: ${newPromo.title}`,
        message: newPromo.description,
        type: 'promo',
        timestamp: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
        read: false,
        promoId: newPromo.id,
      };

      saveNotifications([promoNotification, ...notifications]);
      setActiveToast(promoNotification);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `promotions/${newPromo.id}`);
    }
  };

  const handleDeletePromotion = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'promotions', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `promotions/${id}`);
    }
  };

  const handleClaimCoupon = async (promo: Promotion) => {
    if (!currentUser) {
      setIsLoginModalOpen(true);
      return;
    }

    const newCoupon: Coupon = {
      id: `coupon_${Date.now()}`,
      code: promo.code || `VU${Math.floor(100 + Math.random() * 900)}`,
      value: promo.value || 10,
      costPoints: 0,
      redeemedAt: new Date().toISOString(),
      used: false,
    };

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', currentUser.id);
        const snap = await tx.get(userRef);
        if (!snap.exists()) return;
        const uData = snap.data();
        const claimed = Array.isArray(uData.claimedPromoIds) ? [...uData.claimedPromoIds] : [];
        if (claimed.includes(promo.id)) return;
        claimed.push(promo.id);
        const coupons: Coupon[] = Array.isArray(uData.coupons) ? [...uData.coupons, newCoupon] : [newCoupon];
        tx.update(userRef, {
          claimedPromoIds: claimed,
          coupons,
          updatedAt: serverTimestamp(),
        });
      });

      if (soundEnabled) {
        playNotificationSound('success');
      }

      const claimNotification: Notification = {
        id: `notif_${Date.now()}`,
        title: language === 'th' ? '🎟️ เก็บส่วนลดสำเร็จ!' : '🎟️ Coupon Claimed!',
        message:
          language === 'th'
            ? `คุณได้รับคูปองมูลค่า ฿${promo.value} เรียบร้อยแล้ว! สามารถเลือกใช้โค้ด ${newCoupon.code} หักส่วนลดเพิ่มได้ตอนยืนยันตะกร้าสั่งซื้อ`
            : `Coupon code ${newCoupon.code} worth ฿${promo.value} added to your rewards wallet! Apply it at checkout.`,
        type: 'success',
        timestamp: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
        read: false,
      };

      saveNotifications([claimNotification, ...notifications]);
      setActiveToast(claimNotification);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.id}`);
    }
  };

  const handleOrderPromoItem = (menuItem: MenuItem, promoPrice: number) => {
    const itemCopy = {
      ...menuItem,
      price: promoPrice,
    };
    setSelectedMenuItem(itemCopy);
  };

  // Stock, Availability, AI Tomorrow Specials, and Voting handlers
  const handleUpdateStock = async (menuItemId: string, newStock: number) => {
    const bounded = Math.max(0, Math.min(1000, Math.round(newStock)));
    try {
      await updateDoc(doc(db, 'menuItems', menuItemId), {
        stock: bounded,
        available: bounded > 0,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `menuItems/${menuItemId}`);
    }
  };

  const handleToggleAvailability = async (menuItemId: string, available: boolean) => {
    try {
      await updateDoc(doc(db, 'menuItems', menuItemId), {
        available,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `menuItems/${menuItemId}`);
    }
  };

  // Feature #4: Publish AI-created special dish directly to TomorrowSpecialsVote
  const handleAddVotingOption = async (newOption: VoteOption) => {
    if (!currentUser) {
      setIsLoginModalOpen(true);
      return;
    }
    try {
      await setDoc(
        doc(db, 'votingOptions', newOption.id),
        stripUndefined({
          ...newOption,
          votedUsers: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      triggerSound('success');
      const notif: Notification = {
        id: `notif_vote_pub_${Date.now()}`,
        title: '✨ เพิ่มเมนูพิเศษเข้าหน้าโหวตพรุ่งนี้แล้ว!',
        message: `เมนู "${newOption.name}" (${newOption.stallName}) พร้อมให้นักศึกษาโหวตและสั่งจองล่วงหน้าแล้ว`,
        timestamp: new Date().toISOString(),
        type: 'success',
        read: false,
      };
      saveNotifications([notif, ...notifications]);
      setActiveToast(notif);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `votingOptions/${newOption.id}`);
    }
  };

  const handleVote = async (optionId: string) => {
    if (!currentUser) {
      setIsLoginModalOpen(true);
      const notif: Notification = {
        id: `toast-vote-${Date.now()}`,
        title: language === 'th' ? 'กรุณาเข้าสู่ระบบ' : language === 'zh' ? '请先登录' : 'Please Sign In',
        message: language === 'th' ? 'กรุณาเข้าสู่ระบบด้วยบัญชี Google เพื่อทำการโหวตอาหารวันพรุ่งนี้' : 'Please sign in with Google to vote.',
        timestamp: new Date().toISOString(),
        type: 'warning',
        read: true,
      };
      setActiveToast(notif);
      return;
    }

    try {
      let addedNewVote = false;
      const optionRef = doc(db, 'votingOptions', optionId);
      const voteRef = doc(db, 'votingOptions', optionId, 'votes', currentUser.id);

      await runTransaction(db, async (tx) => {
        const [optSnap, voteSnap] = await Promise.all([tx.get(optionRef), tx.get(voteRef)]);
        if (!optSnap.exists()) return;
        const currentVotes = Number(optSnap.data().votes || 0);

        if (voteSnap.exists()) {
          tx.delete(voteRef);
          tx.update(optionRef, {
            votes: Math.max(0, currentVotes - 1),
            updatedAt: serverTimestamp(),
          });
          addedNewVote = false;
        } else {
          tx.set(voteRef, {
            userId: currentUser.id,
            createdAt: serverTimestamp(),
          });
          tx.update(optionRef, {
            votes: currentVotes + 1,
            updatedAt: serverTimestamp(),
          });
          addedNewVote = true;
        }
      });

      if (addedNewVote) {
        const earnedPoints = 5;
        await runTransaction(db, async (tx) => {
          const userRef = doc(db, 'users', currentUser.id);
          const snap = await tx.get(userRef);
          if (!snap.exists()) return;
          const pts = Number(snap.data().points || 0);
          tx.update(userRef, {
            points: Math.round(pts + earnedPoints),
            updatedAt: serverTimestamp(),
          });
        });

        const voteNotif: Notification = {
          id: `notif_vote_pts_${Date.now()}`,
          title: language === 'th' ? 'ได้รับแต้มโหวตสำเร็จ! 🗳️🌟' : language === 'zh' ? '投票成功获得积分！🗳️🌟' : 'Vote Points Earned! 🗳️🌟',
          message:
            language === 'th'
              ? `ขอบคุณสำหรับการโหวต! คุณได้รับแต้มสะสม +${earnedPoints} คะแนนเรียบร้อยแล้ว`
              : language === 'zh'
              ? `感谢投票！您获得了 +${earnedPoints} 会员积分奖励。`
              : `Thank you for voting! You have earned +${earnedPoints} loyalty points.`,
          timestamp: new Date().toISOString(),
          type: 'success',
          read: false,
        };
        saveNotifications([voteNotif, ...notifications]);
      }

      triggerSound('success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `votingOptions/${optionId}`);
    }
  };

  const handlePreOrderVoteOption = async (option: VoteOption) => {
    if (!currentUser) {
      setIsLoginModalOpen(true);
      return;
    }

    if (currentUser.balance < option.price) {
      const notif: Notification = {
        id: `toast-low-bal-${Date.now()}`,
        title: language === 'th' ? 'วงเงินไม่เพียงพอ' : 'Insufficient Balance',
        message: language === 'th' ? 'กรุณาเติมวงเงิน VU Wallet ในหน้าโปรไฟล์เพื่อทำรายการสำเร็จ' : 'Please top up your virtual wallet.',
        timestamp: new Date().toISOString(),
        type: 'warning',
        read: true,
      };
      setActiveToast(notif);
      triggerSound('alert');
      return;
    }

    const queueNum = `PRE-${Math.floor(100 + Math.random() * 900)}`;
    const orderId = `order_pre_${Date.now()}`;
    const dummyItem: MenuItem = {
      id: option.id,
      name: option.name,
      price: option.price,
      description:
        language === 'th'
          ? 'สั่งจองล่วงหน้าเมนูพิเศษความต้องการวันพรุ่งนี้'
          : language === 'zh'
          ? '民主票选明日特餐早鸟预订'
          : 'Pre-ordered Tomorrow Special Demand Vote',
      image: option.image,
      category: 'อาหารจานเดียว',
      stallName: option.stallName,
      prepTime: 5,
      rating: 5.0,
      available: true,
      stock: 99,
      maxStock: 99,
    };

    const newOrder: Order = {
      id: orderId,
      userId: currentUser.id,
      queueNumber: queueNum,
      items: [
        {
          id: `ci_pre_${Date.now()}`,
          menuItem: dummyItem,
          quantity: 1,
          notes: language === 'th' ? 'สั่งจองล่วงหน้าเมนูพิเศษพรุ่งนี้' : 'Pre-order Tomorrow Special',
          selectedOptions: [],
        },
      ],
      totalAmount: option.price,
      status: 'pending',
      paymentStatus: 'paid',
      createdAt: new Date().toISOString(),
      stallName: option.stallName,
      deliveryType: 'pickup',
    };

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', currentUser.id);
        const snap = await tx.get(userRef);
        if (!snap.exists()) return;
        const bal = Number(snap.data().balance || 0);
        const pts = Number(snap.data().points || 0);
        if (bal < option.price) throw new Error('Insufficient balance');
        tx.update(userRef, {
          balance: Number((bal - option.price).toFixed(2)),
          points: Math.round(pts + 10),
          updatedAt: serverTimestamp(),
        });
      });

      await runTransaction(db, async (tx) => {
        const optRef = doc(db, 'votingOptions', option.id);
        const snap = await tx.get(optRef);
        if (!snap.exists()) return;
        const curPre = Number(snap.data().preOrdersCount || 0);
        tx.update(optRef, {
          preOrdersCount: curPre + 1,
          updatedAt: serverTimestamp(),
        });
      });

      await setDoc(
        doc(db, 'orders', orderId),
        stripUndefined({
          ...newOrder,
          updatedAt: serverTimestamp(),
        })
      );

      saveActiveOrderId(orderId);

      const notif: Notification = {
        id: `toast-preorder-${Date.now()}`,
        title: language === 'th' ? 'สั่งจองล่วงหน้าสำเร็จ! 🟢' : 'Pre-ordered successfully! 🟢',
        message:
          language === 'th'
            ? `สั่งล่วงหน้า ${translateData(option.name)} (คิวจอง: ${queueNum}) เรียบร้อยแล้ว ระบบหักวงเงิน VU Wallet และคุณได้รับแต้มสะสม +10 คะแนน`
            : `Successfully pre-ordered ${translateData(option.name)} (Queue: ${queueNum}) & received +10 loyalty points!`,
        timestamp: new Date().toISOString(),
        type: 'success',
        read: true,
      };

      const preorderPointsNotif: Notification = {
        id: `notif_preorder_pts_${Date.now()}`,
        title: language === 'th' ? 'ได้รับแต้มจองพิเศษล่วงหน้า! 🌟' : 'Pre-order Points Earned! 🌟',
        message:
          language === 'th'
            ? `ยินดีด้วย! คุณได้รับ +10 คะแนน จากการสั่งจองพิเศษล่วงหน้าเมนูเด็ดวันพรุ่งนี้`
            : `Congratulations! You earned +10 loyalty points from pre-ordering tomorrow's special menu!`,
        timestamp: new Date().toISOString(),
        type: 'success',
        read: false,
      };

      saveNotifications([preorderPointsNotif, notif, ...notifications]);
      setActiveToast(notif);
      triggerSound('success');
      setActiveTrackerView(true);
      setMobileTab('tracker');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
    }
  };

  const handleExpressOrder = async (item: MenuItem) => {
    if (competitionDemoMode) {
      setSelectedV6DraftSlot(null);
      return;
    }

    if (!currentUser) {
      setIsLoginModalOpen(true);
      return;
    }

    const cartItemId = `${item.id}-express-${Date.now()}`;
    const expressCartItem: CartItem = {
      id: cartItemId,
      menuItem: item,
      quantity: 1,
      notes: language === 'th' ? 'สั่งด่วนผ่าน Food Gacha' : 'Express Order via Food Gacha',
      selectedOptions: [],
    };

    setCart([expressCartItem]);

    const queueNum = `VU-${Math.floor(100 + Math.random() * 900)}`;
    const orderId = `order_${Date.now()}`;
    const newOrder: Order = {
      id: orderId,
      userId: currentUser.id,
      queueNumber: queueNum,
      items: [expressCartItem],
      totalAmount: item.price,
      status: 'pending',
      paymentStatus: 'pending_payment',
      createdAt: new Date().toISOString(),
      stallName: item.stallName,
      deliveryType: 'pickup',
    };

    try {
      await setDoc(
        doc(db, 'orders', orderId),
        stripUndefined({
          ...newOrder,
          updatedAt: serverTimestamp(),
        })
      );
      saveActiveOrderId(orderId);
      setCart([]);
      setIsCartOpen(false);
      setActiveTrackerView(true);
      setMobileTab('tracker');
      triggerSound('alert');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
    }
  };

  // Mark all notifications as read
  const handleMarkAllRead = () => {
    const updated = notifications.map((n) => ({ ...n, read: true }));
    saveNotifications(updated);
  };

  // Total unread count
  const unreadCount = notifications.filter((n) => !n.read).length;

  const activeStudentReservationCount = v6Reservations.filter(
    (r) => r.status === 'confirmed' || r.status === 'ready'
  ).length;

  const isAuthorizedOperator = !currentUser || isAdminUser;

  const handleOperatorSwitchView = (nextView: 'student' | 'chef') => {
    setSelectedV6DraftSlot(null);
    setShowLegacyVendorWorkspace(false);
    setCurrentView(nextView);
    if (nextView === 'chef') {
      setVendorTab('today');
      setMobileTab('chef');
    } else {
      setStudentTab('home');
      setMobileTab('home');
    }
    setDemoEpoch((n) => n + 1);
    if (competitionDemoMode) {
      void refreshV6DemoData();
    }
  };

  const handleV6ReservationConfirmed = (res: V6Reservation) => {
    setActiveV6ReservationId(res.id);
    triggerSound('success');
    const bookedNotif: Notification = {
      id: `notif_v6_booked_${Date.now()}`,
      title: `จองอาหารสำเร็จ · ${res.referenceCode}`,
      message: `${res.menuNameSnapshot} × ${res.quantity} (${Math.round(res.totalSatang / 100)} บาท · จ่ายเมื่อรับ) รอบ ${res.slotLabel}`,
      timestamp: new Date().toISOString(),
      type: 'success',
      read: false,
    };
    saveNotifications([bookedNotif, ...notifications]);
    setActiveToast(bookedNotif);
  };

  const handleV6WaitlistUpdated = (msg: string) => {
    const wlNotif: Notification = {
      id: `notif_v6_wl_${Date.now()}`,
      title: 'เปิดรับการแจ้งเตือนเมื่อเปิดจองเพิ่ม',
      message: msg,
      timestamp: new Date().toISOString(),
      type: 'info',
      read: false,
    };
    saveNotifications([wlNotif, ...notifications]);
    setActiveToast(wlNotif);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0B1729] font-sans flex flex-col">
      {competitionDemoMode ? (
        <>
          {/* Clean Sticky Startup Header (3 zones: Brand · Nav Links · Role Switcher, Notification & Profile) */}
          <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
              {/* Brand + Discreet Demo Indicator */}
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (currentView === 'student') {
                      setStudentTab('home');
                    } else {
                      setVendorTab('today');
                    }
                  }}
                  className="flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#0B1729] text-white font-bold text-xs flex items-center justify-center">
                    KR
                  </div>
                  <div>
                    <span className="font-bold text-base sm:text-lg tracking-tight text-[#0B1729] block leading-none">
                      KINRAI <span className="text-[#F97316]">AI</span>
                    </span>
                    <span className="hidden lg:block text-xs text-[#475569] leading-none mt-1">
                      Less Waiting. More Living.
                    </span>
                  </div>
                </button>
                <span
                  id="demo-dataset-indicator"
                  className="px-2 py-1 rounded-md bg-[#F1F5F9] border border-slate-200 text-xs font-semibold text-[#475569] whitespace-nowrap"
                >
                  ข้อมูลสาธิต
                </span>
              </div>

              {/* Center Desktop Navigation Links (Single Primary Navigation System) */}
              <nav className="hidden md:flex items-center gap-1" aria-label="Primary Navigation">
                {currentView === 'student' ? (
                  <>
                    {(
                      [
                        { id: 'home', label: 'หน้าหลัก' },
                        { id: 'discover', label: 'ค้นหาอาหาร' },
                        { id: 'reservations', label: 'รายการจองของฉัน' },
                        { id: 'profile', label: 'โปรไฟล์' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setStudentTab(item.id)}
                        className={`px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors relative ${
                          studentTab === item.id
                            ? 'text-[#F97316] bg-[#FFCC99]/25'
                            : 'text-[#475569] hover:text-[#0B1729] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        {item.label}
                        {item.id === 'reservations' && activeStudentReservationCount > 0 && (
                          <span className="ml-1.5 inline-flex items-center justify-center min-w-[20px] h-5 px-1 text-xs font-bold bg-[#F97316] text-white rounded-full tabular-nums">
                            {activeStudentReservationCount}
                          </span>
                        )}
                      </button>
                    ))}
                  </>
                ) : (
                  <>
                    {(
                      [
                        { id: 'today', label: 'ภาพรวมวันนี้' },
                        { id: 'open', label: 'เปิดรับจอง' },
                        { id: 'prepare', label: 'ต้องเตรียม' },
                        { id: 'insights', label: 'ข้อมูลร้าน' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setShowLegacyVendorWorkspace(false);
                          setVendorTab(item.id);
                        }}
                        className={`px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                          vendorTab === item.id && !showLegacyVendorWorkspace
                            ? 'text-[#F97316] bg-[#FFCC99]/25'
                            : 'text-[#475569] hover:text-[#0B1729] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </>
                )}
              </nav>

              {/* Right Actions: Compact Role Switcher (Authorized Operators Only) + Notification + Profile */}
              <div className="flex items-center gap-2 shrink-0">
                {isAuthorizedOperator && (
                  <div
                    id="header-role-switcher"
                    className="inline-flex items-center p-1 rounded-xl bg-[#F1F5F9] border border-slate-200"
                    role="group"
                    aria-label="สลับมุมมองสาธิต"
                  >
                    <button
                      id="btn-view-student"
                      type="button"
                      onClick={() => handleOperatorSwitchView('student')}
                      className={`min-h-[32px] px-2.5 sm:px-3 py-1 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        currentView === 'student'
                          ? 'bg-[#0B1729] text-white'
                          : 'text-[#475569] hover:text-[#0B1729]'
                      }`}
                    >
                      นักศึกษา
                    </button>
                    <button
                      id="btn-view-chef"
                      type="button"
                      onClick={() => handleOperatorSwitchView('chef')}
                      className={`min-h-[32px] px-2.5 sm:px-3 py-1 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        currentView === 'chef'
                          ? 'bg-[#0B1729] text-white'
                          : 'text-[#475569] hover:text-[#0B1729]'
                      }`}
                    >
                      ร้านค้า
                    </button>
                  </div>
                )}

                <button
                  id="btn-header-notifications"
                  type="button"
                  onClick={() => setIsNotificationsOpen(true)}
                  aria-label="การแจ้งเตือน"
                  className="relative min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 bg-white hover:bg-[#F1F5F9] flex items-center justify-center text-[#0B1729] cursor-pointer transition-colors"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-[#F97316] text-white text-xs font-bold rounded-full flex items-center justify-center tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <button
                  id="btn-header-profile"
                  type="button"
                  onClick={() => {
                    if (currentView === 'student') {
                      setStudentTab('profile');
                    } else {
                      setIsLoginModalOpen(true);
                    }
                  }}
                  aria-label="โปรไฟล์ผู้ใช้งาน"
                  className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 bg-white hover:bg-[#F1F5F9] flex items-center justify-center text-[#0B1729] overflow-hidden cursor-pointer transition-colors"
                >
                  {currentUser?.avatar ? (
                    <img
                      src={currentUser.avatar}
                      alt={currentUser.name}
                      className="w-8 h-8 rounded-lg object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <UserIcon className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </header>

          {/* Main Content Workspace */}
          <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-12">
            {currentView === 'student' && (
              <>
                {studentTab === 'home' && (
                  <div className="space-y-6">
                    {/* Hero Header */}
                    <section className="space-y-1.5">
                      <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1729] tracking-tight">
                        วันนี้กินอะไรดี?
                      </h1>
                      <p className="text-sm sm:text-base text-[#475569]">
                        วางแผนมื้ออาหารล่วงหน้า ใช้เวลาพักได้เต็มที่
                      </p>
                    </section>

                    {v6Notifications.length > 0 && (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-sm text-emerald-900 space-y-1">
                        <p className="font-bold text-emerald-800">{v6Notifications[0].title}</p>
                        <p className="text-sm">{v6Notifications[0].message}</p>
                      </div>
                    )}

                    {/* Compact Student AI Assistant */}
                    <AiMealAssistant
                      menuItems={menuItems}
                      language={language}
                      onAddToCart={handleAddToCart}
                      onSelectItem={(it) => setSelectedMenuItem(it)}
                      onExpressOrder={handleExpressOrder}
                      v6Mode
                      v6ServiceDate={v6ServiceDate}
                      onSelectV6Match={(offerId, slotId) => {
                        setSelectedV6DraftSlot({ offerId, slotId });
                        const board = document.getElementById('student-reservation-board');
                        board?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      onFallbackToDiscover={() => setStudentTab('discover')}
                      onDemandIntentRecorded={() => setDemoEpoch((n) => n + 1)}
                    />

                    {/* Available Meal Offers */}
                    <StudentReservationBoard
                      mode="home"
                      offers={v6Offers}
                      serviceDate={v6ServiceDate}
                      userId={v6UserId}
                      isLoading={isLoadingV6Offers}
                      searchQuery={searchQuery}
                      onSearchChange={setSearchQuery}
                      selectedStallId={selectedStallId}
                      onSelectStallId={setSelectedStallId}
                      selectedDraftSlot={selectedV6DraftSlot}
                      onSelectDraftSlot={setSelectedV6DraftSlot}
                      onRefreshOffers={refreshV6DemoData}
                      onReservationConfirmed={handleV6ReservationConfirmed}
                      onWaitlistUpdated={handleV6WaitlistUpdated}
                      onNavigateToMyReservations={() => setStudentTab('reservations')}
                      onNavigateToDiscover={() => setStudentTab('discover')}
                    />
                  </div>
                )}

                {studentTab === 'discover' && (
                  <div>
                    <StudentReservationBoard
                      mode="discover"
                      offers={v6Offers}
                      serviceDate={v6ServiceDate}
                      userId={v6UserId}
                      isLoading={isLoadingV6Offers}
                      searchQuery={searchQuery}
                      onSearchChange={setSearchQuery}
                      selectedStallId={selectedStallId}
                      onSelectStallId={setSelectedStallId}
                      selectedDraftSlot={selectedV6DraftSlot}
                      onSelectDraftSlot={setSelectedV6DraftSlot}
                      onRefreshOffers={refreshV6DemoData}
                      onReservationConfirmed={handleV6ReservationConfirmed}
                      onWaitlistUpdated={handleV6WaitlistUpdated}
                      onNavigateToMyReservations={() => setStudentTab('reservations')}
                    />
                  </div>
                )}

                {studentTab === 'reservations' && (
                  <div>
                    <OrderTracker
                      activeOrder={currentActiveOrder}
                      orderHistory={orders}
                      onCancelOrder={handleCancelOrder}
                      onSimulatePayment={handleSimulatePayment}
                      onSimulatePickup={handleSimulatePickup}
                      onCloseTracker={() => setStudentTab('home')}
                      language={language}
                      currentUser={currentUser}
                      onOpenLogin={() => setIsLoginModalOpen(true)}
                      onPayViaWallet={deductBalance}
                      competitionDemoMode
                      v6Reservations={v6Reservations}
                      activeV6ReservationId={activeV6ReservationId}
                      onCancelV6Reservation={handleCancelV6Reservation}
                      onRefreshV6Reservations={() => void refreshV6DemoData()}
                      cancellingV6Id={cancellingV6Id}
                    />
                  </div>
                )}

                {studentTab === 'profile' && (
                  <div className="max-w-xl mx-auto space-y-5">
                    <div>
                      <h2 className="text-xl sm:text-2xl font-bold text-[#0B1729]">โปรไฟล์ของฉัน</h2>
                      <p className="text-sm text-[#475569] mt-0.5">
                        จัดการบัญชีผู้ใช้งานและการแจ้งเตือนการรับอาหาร
                      </p>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-2xl bg-[#F1F5F9] border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                          {currentUser?.avatar ? (
                            <img
                              src={currentUser.avatar}
                              alt={currentUser.name}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <UserIcon className="w-7 h-7 text-[#475569]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-base font-bold text-[#0B1729] truncate">
                            {currentUser?.name || 'นักศึกษาโรงอาหาร'}
                          </h3>
                          <p className="text-sm text-[#475569] truncate">
                            {currentUser?.email || 'ใช้งานในโหมดทดลองจองมื้ออาหาร'}
                          </p>
                          {isAdminUser && (
                            <span className="inline-flex items-center gap-1 mt-1.5 text-xs font-semibold text-[#F97316]">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              ผู้ดูแลระบบ
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-slate-100 pt-4 space-y-3">
                        <button
                          type="button"
                          onClick={() => setStudentTab('reservations')}
                          className="w-full min-h-[44px] px-4 py-2.5 bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-slate-200 rounded-xl text-sm font-semibold text-[#0B1729] flex items-center justify-between cursor-pointer"
                        >
                          <span>รายการจองของฉัน</span>
                          <span className="text-[#F97316] font-bold tabular-nums">
                            {v6Reservations.length} รายการ
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSoundEnabled(!soundEnabled)}
                          className="w-full min-h-[44px] px-4 py-2.5 bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-slate-200 rounded-xl text-sm font-semibold text-[#0B1729] flex items-center justify-between cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            {soundEnabled ? (
                              <Volume2 className="w-4 h-4 text-[#F97316]" />
                            ) : (
                              <VolumeX className="w-4 h-4 text-[#475569]" />
                            )}
                            <span>เสียงแจ้งเตือน</span>
                          </span>
                          <span className="text-xs font-semibold text-[#475569]">
                            {soundEnabled ? 'เปิดอยู่' : 'ปิดอยู่'}
                          </span>
                        </button>
                      </div>

                      <div className="border-t border-slate-100 pt-4 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => setIsLoginModalOpen(true)}
                          className="flex-1 min-h-[44px] px-4 py-2.5 bg-[#0B1729] hover:bg-slate-800 text-white rounded-xl text-sm font-semibold cursor-pointer"
                        >
                          {currentUser ? 'จัดการบัญชีผู้ใช้งาน' : 'เข้าสู่ระบบด้วย Google'}
                        </button>
                        {currentUser && (
                          <button
                            type="button"
                            onClick={() => void handleLogout()}
                            className="min-h-[44px] px-4 py-2.5 bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 text-red-700 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <LogOut className="w-4 h-4" />
                            <span>ออกจากระบบ</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {currentView === 'chef' && (
              <div>
                <VendorView
                  orders={orders}
                  menuItems={menuItems}
                  votingOptions={hydratedVotingOptions}
                  onUpdateStatus={handleChefUpdateStatus}
                  onSimulateIncomingOrder={handleSimulateIncomingOrder}
                  onUpdateStock={handleUpdateStock}
                  onToggleAvailability={handleToggleAvailability}
                  onSaveNoteTranslation={handleSaveOrderNoteTranslation}
                  onAddVotingOption={handleAddVotingOption}
                  isAdminUser={isAdminUser}
                  language={language}
                  activePromotions={promotions}
                  onBroadcastPromotion={handleBroadcastPromotion}
                  onDeletePromotion={handleDeletePromotion}
                  stalls={FOOD_STALLS}
                  competitionDemoMode
                  showLegacyWorkspace={showLegacyVendorWorkspace}
                  onExitLegacyWorkspace={() => setShowLegacyVendorWorkspace(false)}
                  vendorTab={vendorTab}
                  onChangeVendorTab={setVendorTab}
                  onDemoStateChanged={() => void refreshV6DemoData()}
                  demoEpoch={demoEpoch}
                />
              </div>
            )}
          </main>

          {/* Mobile Bottom Navigation Bar (4 tabs, <= 15% height) */}
          <nav
            className="md:hidden fixed bottom-0 inset-x-0 h-16 bg-white border-t border-slate-200 flex items-center justify-around z-30 px-2"
            aria-label="Mobile Bottom Navigation"
          >
            {currentView === 'student' ? (
              <>
                <button
                  type="button"
                  onClick={() => setStudentTab('home')}
                  className={`flex flex-col items-center justify-center flex-1 py-1 cursor-pointer ${
                    studentTab === 'home' ? 'text-[#F97316] font-semibold' : 'text-[#64748B]'
                  }`}
                >
                  <Home className="w-5 h-5 mb-0.5" />
                  <span className="text-[11px]">หน้าหลัก</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudentTab('discover')}
                  className={`flex flex-col items-center justify-center flex-1 py-1 cursor-pointer ${
                    studentTab === 'discover' ? 'text-[#F97316] font-semibold' : 'text-[#64748B]'
                  }`}
                >
                  <Search className="w-5 h-5 mb-0.5" />
                  <span className="text-[11px]">ค้นหาอาหาร</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudentTab('reservations')}
                  className={`flex flex-col items-center justify-center flex-1 py-1 relative cursor-pointer ${
                    studentTab === 'reservations' ? 'text-[#F97316] font-semibold' : 'text-[#64748B]'
                  }`}
                >
                  <ClipboardList className="w-5 h-5 mb-0.5" />
                  <span className="text-[11px]">รายการจอง</span>
                  {activeStudentReservationCount > 0 && (
                    <span className="absolute top-1 right-5 w-2 h-2 rounded-full bg-[#F97316]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setStudentTab('profile')}
                  className={`flex flex-col items-center justify-center flex-1 py-1 cursor-pointer ${
                    studentTab === 'profile' ? 'text-[#F97316] font-semibold' : 'text-[#64748B]'
                  }`}
                >
                  <UserIcon className="w-5 h-5 mb-0.5" />
                  <span className="text-[11px]">โปรไฟล์</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShowLegacyVendorWorkspace(false);
                    setVendorTab('today');
                  }}
                  className={`flex flex-col items-center justify-center flex-1 py-1 cursor-pointer ${
                    vendorTab === 'today' ? 'text-[#F97316] font-semibold' : 'text-[#64748B]'
                  }`}
                >
                  <LayoutDashboard className="w-5 h-5 mb-0.5" />
                  <span className="text-[11px]">ภาพรวม</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLegacyVendorWorkspace(false);
                    setVendorTab('open');
                  }}
                  className={`flex flex-col items-center justify-center flex-1 py-1 cursor-pointer ${
                    vendorTab === 'open' ? 'text-[#F97316] font-semibold' : 'text-[#64748B]'
                  }`}
                >
                  <PlusCircle className="w-5 h-5 mb-0.5" />
                  <span className="text-[11px]">เปิดรับจอง</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLegacyVendorWorkspace(false);
                    setVendorTab('prepare');
                  }}
                  className={`flex flex-col items-center justify-center flex-1 py-1 cursor-pointer ${
                    vendorTab === 'prepare' ? 'text-[#F97316] font-semibold' : 'text-[#64748B]'
                  }`}
                >
                  <ChefHat className="w-5 h-5 mb-0.5" />
                  <span className="text-[11px]">ต้องเตรียม</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLegacyVendorWorkspace(false);
                    setVendorTab('insights');
                  }}
                  className={`flex flex-col items-center justify-center flex-1 py-1 cursor-pointer ${
                    vendorTab === 'insights' ? 'text-[#F97316] font-semibold' : 'text-[#64748B]'
                  }`}
                >
                  <BarChart3 className="w-5 h-5 mb-0.5" />
                  <span className="text-[11px]">ข้อมูลร้าน</span>
                </button>
              </>
            )}
          </nav>
        </>
      ) : (
        /* Full Sandbox Mode (Legacy POS, Gacha, Voting, Cart) */
        <div className="flex-1 flex flex-col w-full max-w-5xl mx-auto bg-slate-50 min-h-screen relative pb-20">
          {mobileTab === 'home' && (
            <div className="animate-in fade-in duration-300">
              <CanteenHeader
                stalls={FOOD_STALLS}
                selectedStallId={selectedStallId}
                onSelectStall={(id) => setSelectedStallId(id)}
                searchQuery={searchQuery}
                onSearchChange={(q) => setSearchQuery(q)}
                selectedCategory={selectedCategory}
                onSelectCategory={(cat) => setSelectedCategory(cat)}
                categories={categoriesList}
                notificationsCount={unreadCount}
                onOpenNotifications={() => setIsNotificationsOpen(true)}
                currentView={currentView}
                onChangeView={(view) => {
                  setCurrentView(view);
                  selectMobileTab(view === 'chef' ? 'chef' : 'home');
                }}
                language={language}
                onLanguageChange={handleLanguageChange}
                currentUser={currentUser}
                onOpenLogin={() => setIsLoginModalOpen(true)}
                onLogout={handleLogout}
                onOpenPoints={() => setIsPointsDrawerOpen(true)}
                cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)}
                onOpenCart={() => setIsCartOpen(true)}
                competitionDemoMode={false}
                onToggleCompetitionDemoMode={() => setCompetitionDemoMode(true)}
              />

              <div className="p-4 space-y-5">
                <div className="bg-gradient-to-br from-orange-500 to-amber-500 rounded-3xl p-4 text-white border border-orange-400 shadow-md relative overflow-hidden">
                  <div className="flex gap-3">
                    <div className="w-9 h-9 rounded-xl bg-white text-orange-600 flex items-center justify-center shrink-0 shadow-sm">
                      <QrCode className="w-5 h-5" />
                    </div>
                    <div className="space-y-0.5">
                      <h4 className="font-extrabold text-xs">
                        {language === 'th' ? 'สแกนไว ปรุงเสร็จ รับแจ้งเตือน!' : 'Scan Pay, Alert On Cooked!'}
                      </h4>
                      <p className="text-[10px] text-orange-50 leading-relaxed font-semibold">
                        {language === 'th'
                          ? 'สแกน QR จ่ายเงินผ่านระบบ VU Wallet คิวยิงเข้าร้านปรุงทันที'
                          : 'Secure instant booking, real-time alert updates & virtual balance pay.'}
                      </p>
                    </div>
                  </div>
                </div>

                <PromotionsPanel
                  promotions={promotions}
                  menuItems={menuItems}
                  currentUser={currentUser}
                  onClaimCoupon={handleClaimCoupon}
                  onOrderPromoItem={handleOrderPromoItem}
                  language={language}
                />

                <AiMealAssistant
                  menuItems={menuItems}
                  language={language}
                  onAddToCart={handleAddToCart}
                  onSelectItem={(it) => setSelectedMenuItem(it)}
                  onExpressOrder={handleExpressOrder}
                />

                {selectedStallId === null ? (
                  <div className="space-y-3 pt-1">
                    <div className="flex justify-between items-center px-1">
                      <div>
                        <h3 className="text-xs font-black uppercase tracking-wider text-orange-600 flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5 text-orange-500" />
                          {language === 'th' ? 'ร้านอาหารทั้งหมดใน KINRAI @ VU' : 'KINRAI @ VU Food Stalls'}
                        </h3>
                      </div>
                    </div>

                    <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none">
                      {FOOD_STALLS.map((stall) => (
                        <button
                          key={stall.id}
                          onClick={() => setSelectedStallId(stall.id)}
                          className="w-52 bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden text-left shrink-0 cursor-pointer flex flex-col"
                        >
                          <div className="h-20 w-full relative overflow-hidden bg-slate-50">
                            <img
                              src={stall.image}
                              alt={translateData(stall.name)}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute top-1.5 right-1.5 bg-white/95 px-1.5 py-0.5 rounded-lg text-[9px] font-black text-orange-600">
                              ★ {stall.rating}
                            </div>
                          </div>
                          <div className="p-2.5 flex-1 flex flex-col justify-between min-h-[64px]">
                            <div>
                              <h4 className="font-extrabold text-slate-850 text-xs line-clamp-1">
                                {translateData(stall.name)}
                              </h4>
                              <p className="text-[9.5px] text-slate-450 line-clamp-1 mt-0.5">
                                {translateData(stall.description)}
                              </p>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  (() => {
                    const stall = FOOD_STALLS.find((s) => s.id === selectedStallId);
                    if (!stall) return null;
                    return (
                      <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden">
                        <div className="h-32 w-full relative bg-slate-50">
                          <img
                            src={stall.image}
                            alt={translateData(stall.name)}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                          <button
                            onClick={() => setSelectedStallId(null)}
                            className="absolute top-3 left-3 w-8 h-8 rounded-full bg-slate-900/70 text-white flex items-center justify-center text-xs cursor-pointer"
                          >
                            ←
                          </button>
                          <div className="absolute bottom-3 left-3 right-3 text-white">
                            <h3 className="font-extrabold text-sm sm:text-base">{translateData(stall.name)}</h3>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                )}

                <div className="space-y-4">
                  <div className="flex justify-between items-center px-1">
                    <h3 className="text-sm font-extrabold text-slate-800">
                      {selectedStallId ? 'รายการเมนูอาหาร' : 'เมนูแนะนำ'}
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setMenuViewMode(menuViewMode === 'list' ? 'grid' : 'list')}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        {menuViewMode === 'list' ? 'Grid' : 'List'}
                      </button>
                    </div>
                  </div>
                  <div className={menuViewMode === 'list' ? 'flex flex-col gap-3.5' : 'grid grid-cols-2 gap-3'}>
                    {filteredMenuItems.map((item) => (
                      <MenuCard
                        key={item.id}
                        item={item}
                        onSelectItem={(it) => setSelectedMenuItem(it)}
                        onExpressOrder={handleExpressOrder}
                        language={language}
                        viewMode={menuViewMode}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {mobileTab === 'gacha' && (
            <div className="p-4 space-y-4">
              <FoodSlotMachine
                menuItems={menuItems}
                onSelectItem={(it) => setSelectedMenuItem(it)}
                onExpressOrder={handleExpressOrder}
                language={language}
              />
              <AiMealAssistant
                menuItems={menuItems}
                language={language}
                onAddToCart={handleAddToCart}
                onSelectItem={(it) => setSelectedMenuItem(it)}
                onExpressOrder={handleExpressOrder}
              />
            </div>
          )}

          {mobileTab === 'vote' && (
            <div className="p-4">
              <TomorrowSpecialsVote
                votingOptions={hydratedVotingOptions}
                onVote={handleVote}
                onPreOrder={handlePreOrderVoteOption}
                language={language}
                currentUser={currentUser}
              />
            </div>
          )}

          {mobileTab === 'tracker' && (
            <div className="p-4">
              <OrderTracker
                activeOrder={currentActiveOrder}
                orderHistory={orders}
                onCancelOrder={handleCancelOrder}
                onSimulatePayment={handleSimulatePayment}
                onSimulatePickup={handleSimulatePickup}
                onCloseTracker={() => selectMobileTab('home')}
                language={language}
                currentUser={currentUser}
                onOpenLogin={() => setIsLoginModalOpen(true)}
                onPayViaWallet={deductBalance}
                competitionDemoMode={false}
              />
            </div>
          )}

          {(mobileTab === 'chef' || currentView === 'chef') && (
            <div className="p-4">
              <VendorView
                orders={orders}
                menuItems={menuItems}
                votingOptions={hydratedVotingOptions}
                onUpdateStatus={handleChefUpdateStatus}
                onSimulateIncomingOrder={handleSimulateIncomingOrder}
                onUpdateStock={handleUpdateStock}
                onToggleAvailability={handleToggleAvailability}
                onSaveNoteTranslation={handleSaveOrderNoteTranslation}
                onAddVotingOption={handleAddVotingOption}
                isAdminUser={isAdminUser}
                language={language}
                activePromotions={promotions}
                onBroadcastPromotion={handleBroadcastPromotion}
                onDeletePromotion={handleDeletePromotion}
                stalls={FOOD_STALLS}
                competitionDemoMode={false}
              />
            </div>
          )}

          {currentView === 'student' && (
            <button
              id="btn-floating-cart-fab"
              onClick={() => setIsCartOpen(true)}
              className="fixed bottom-20 right-4 z-40 p-3.5 rounded-full bg-orange-500 text-white shadow-lg flex items-center justify-center cursor-pointer"
              title="ตะกร้าของฉัน"
            >
              <ShoppingBag className="w-5 h-5" />
              {cart.reduce((sum, item) => sum + item.quantity, 0) > 0 && (
                <span className="ml-1.5 text-xs font-bold">
                  {cart.reduce((sum, item) => sum + item.quantity, 0)}
                </span>
              )}
            </button>
          )}

          <div className="fixed bottom-0 inset-x-0 h-16 bg-white border-t border-slate-200 flex items-center justify-around z-30">
            <button
              onClick={() => selectMobileTab('home')}
              className={`flex flex-col items-center flex-1 py-1 cursor-pointer ${
                mobileTab === 'home' ? 'text-orange-600 font-bold' : 'text-slate-400'
              }`}
            >
              <Utensils className="w-5 h-5 mb-0.5" />
              <span className="text-[10px]">หน้าหลัก</span>
            </button>
            <button
              onClick={() => selectMobileTab('gacha')}
              className={`flex flex-col items-center flex-1 py-1 cursor-pointer ${
                mobileTab === 'gacha' ? 'text-orange-600 font-bold' : 'text-slate-400'
              }`}
            >
              <Sparkles className="w-5 h-5 mb-0.5" />
              <span className="text-[10px]">Gacha</span>
            </button>
            <button
              onClick={() => selectMobileTab('vote')}
              className={`flex flex-col items-center flex-1 py-1 cursor-pointer ${
                mobileTab === 'vote' ? 'text-orange-600 font-bold' : 'text-slate-400'
              }`}
            >
              <ThumbsUp className="w-5 h-5 mb-0.5" />
              <span className="text-[10px]">โหวต</span>
            </button>
            <button
              onClick={() => selectMobileTab('tracker')}
              className={`flex flex-col items-center flex-1 py-1 cursor-pointer ${
                mobileTab === 'tracker' ? 'text-orange-600 font-bold' : 'text-slate-400'
              }`}
            >
              <Timer className="w-5 h-5 mb-0.5" />
              <span className="text-[10px]">ติดตามคิว</span>
            </button>
            <button
              onClick={() => selectMobileTab('chef')}
              className={`flex flex-col items-center flex-1 py-1 cursor-pointer ${
                mobileTab === 'chef' ? 'text-orange-600 font-bold' : 'text-slate-400'
              }`}
            >
              <Store className="w-5 h-5 mb-0.5" />
              <span className="text-[10px]">ร้านค้า</span>
            </button>
          </div>
        </div>
      )}

      {/* Non-blocking Toast Banner */}
      {activeToast && (
        <div className="fixed top-20 right-4 left-4 sm:left-auto sm:w-96 z-50 animate-in slide-in-from-top duration-200">
          <div className="bg-[#0B1729] text-white rounded-2xl p-4 shadow-xl border border-slate-700 flex items-start gap-3">
            <div className="flex-1 space-y-0.5">
              <h4 className="text-xs font-bold text-[#FFCC99]">{activeToast.title}</h4>
              <p className="text-xs text-slate-200 leading-relaxed">{activeToast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveToast(null)}
              className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Unobtrusive Demo Operator Drawer (Hidden from ordinary signed-in students) */}
      <DemoOperatorDrawer
        currentView={currentView}
        activeScenarioId={activeScenarioId}
        serviceDate={v6ServiceDate}
        competitionDemoMode={competitionDemoMode}
        onToggleCompetitionDemoMode={() => {
          setCompetitionDemoMode((prev) => !prev);
        }}
        showLegacyVendorWorkspace={showLegacyVendorWorkspace}
        onToggleLegacyVendorWorkspace={() => setShowLegacyVendorWorkspace((prev) => !prev)}
        onScenarioChanged={async (nextScenarioId, nextDate) => {
          setSelectedV6DraftSlot(null);
          setActiveScenarioId(nextScenarioId);
          setV6ServiceDate(nextDate);
          setDemoEpoch((n) => n + 1);
          await refreshV6DemoData();
        }}
        isAuthorizedOperator={isAuthorizedOperator}
      />

      {/* Interactive Notification History Modal overlay */}
      {isNotificationsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[80vh] animate-in fade-in zoom-in-95 duration-200">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-orange-600 text-white">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-amber-300" />
                <h3 className="font-bold text-sm">
                  {language === 'th' ? 'ศูนย์แจ้งเตือนสถานะอาหาร' :
                   language === 'zh' ? '消息通知中心' :
                   'Food Notification Center'}
                </h3>
              </div>
              <button
                id="btn-close-notif-center"
                onClick={() => {
                  handleMarkAllRead();
                  setIsNotificationsOpen(false);
                }}
                className="p-1 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 flex-1">
              {notifications.length === 0 ? (
                <div className="text-center py-12 text-slate-400 space-y-2">
                  <span className="text-3xl block">🔕</span>
                  <p className="text-xs">
                    {language === 'th' ? 'ไม่มีรายการแจ้งเตือนคิวหรือระบบในขณะนี้' :
                     language === 'zh' ? '当前没有新通知' :
                     'No new notifications or updates in queue'}
                  </p>
                </div>
              ) : (
                notifications.map((notif) => (
                  <div
                    key={notif.id}
                    className={`p-3 rounded-xl border flex gap-2.5 transition-colors ${
                      notif.read ? 'bg-slate-50 border-slate-100' : 'bg-orange-50/50 border-orange-100'
                    }`}
                  >
                    <span className="text-lg">
                      {notif.type === 'success' ? '✅' : notif.type === 'warning' ? '⚠️' : notif.type === 'promo' ? '📣' : 'ℹ️'}
                    </span>
                    <div className="space-y-0.5 flex-1">
                      <h4 className="text-xs font-bold text-slate-800">{notif.title}</h4>
                      <p className="text-[11px] text-slate-500 leading-relaxed">{notif.message}</p>
                      <span className="text-[9px] text-slate-400 block pt-1">
                        {new Date(notif.timestamp).toLocaleTimeString(language === 'th' ? 'th-TH' : language === 'zh' ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        {language === 'th' ? ' น.' : ''}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-between items-center shrink-0">
              <button
                id="btn-mark-all-read"
                onClick={handleMarkAllRead}
                className="text-xs text-orange-500 font-bold hover:underline cursor-pointer"
              >
                {language === 'th' ? 'ทำเครื่องหมายว่าอ่านแล้วทั้งหมด' :
                 language === 'zh' ? '全部标记为已读' :
                 'Mark all as read'}
              </button>
              <button
                id="btn-close-notif-bottom"
                onClick={() => setIsNotificationsOpen(false)}
                className="px-4 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm cursor-pointer"
              >
                {language === 'th' ? 'ปิดหน้าต่าง' :
                 language === 'zh' ? '关闭窗口' :
                 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Item Customizer Modal overlay */}
      {selectedMenuItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm">
            <CustomizerModal
              item={selectedMenuItem}
              onClose={() => setSelectedMenuItem(null)}
              onAddToCart={handleAddToCart}
              language={language}
            />
          </div>
        </div>
      )}

      {/* Cart Drawer overlay (Full Sandbox mode) */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => {
          setIsCartOpen(false);
        }}
        cartItems={cart}
        onRemoveItem={handleRemoveFromCart}
        onCheckout={handleCheckout}
        language={language}
        currentUser={currentUser}
        competitionDemoMode={false}
      />

      {/* Points Center Drawer overlay */}
      {isPointsDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-black/60 backdrop-blur-sm flex justify-end animate-in fade-in duration-200">
          <div className="absolute inset-0" onClick={() => setIsPointsDrawerOpen(false)}></div>
          <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-300">
            <div className="p-5 border-b border-orange-100 flex items-center justify-between bg-orange-500 text-white relative">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
                  <Star className="w-5 h-5 text-amber-300 fill-amber-300 animate-pulse" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base tracking-tight">
                    {language === 'th' ? 'ศูนย์แต้มสะสม KINRAI @ VU Points' : 'KINRAI @ VU Rewards Club'}
                  </h3>
                  <p className="text-[10px] text-orange-100 font-medium">Earn loyalty points on every meal & activity</p>
                </div>
              </div>
              <button
                onClick={() => setIsPointsDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-black/10 hover:bg-black/20 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 scrollbar-none space-y-4 bg-slate-50">
              <PointsRewardsDashboard
                currentUser={currentUser}
                onUpdateUser={(updated) => {
                  void handleUpdateUserProfile({
                    points: Math.round(updated.points),
                    coupons: updated.coupons,
                    dailyPointsClaimedDate: updated.dailyPointsClaimedDate,
                  });
                }}
                onOpenLogin={() => {
                  setIsPointsDrawerOpen(false);
                  setIsLoginModalOpen(true);
                }}
                language={language}
              />
            </div>
          </div>
        </div>
      )}

      {/* Login Modal overlay */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        currentUser={currentUser}
        onUpdateProfile={handleUpdateUserProfile}
        language={language}
      />

    </div>
  );
}

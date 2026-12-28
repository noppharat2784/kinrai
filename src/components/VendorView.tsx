import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Store,
  ChefHat,
  TrendingUp,
  Clock,
  Utensils,
  Calendar,
  CheckCircle2,
  ArrowUpRight,
  BarChart3,
  Sliders,
  Sparkles,
  RefreshCw,
  Plus,
  Search,
  Check,
  X,
  ChevronDown,
  Layers,
  ShoppingBag,
  Bell,
  AlertCircle,
  Filter,
  Package,
  Flame,
  Award,
  Zap,
  Maximize2,
  Minimize2,
  DollarSign,
  PieChart,
  Megaphone,
  Trash2,
  ExternalLink,
  Loader2
} from 'lucide-react';
import { Order, OrderStatus, MenuItem, Promotion, VoteOption, FoodStall } from '../types';
import { useTranslation, Language } from '../utils/lang';
import TranslatedNoteBadge from './TranslatedNoteBadge';
import VendorPlanningPanel from './VendorPlanningPanel';
import VendorReservationDashboard, { VendorSectionTab } from './VendorReservationDashboard';
import { DEFAULT_DEMO_SERVICE_DATE } from '../domain/date';
import {
  generateAiPromoCopy,
  fetchNextDayFoodForecast,
  NextDayForecastResponse,
  suggestTomorrowSpecials,
  TomorrowSpecialSuggestion
} from '../utils/aiClient';
import {
  createClientRequestId,
  formatAiRecoveryErrorMessage,
  isAbortError,
} from '../utils/aiRequestHelper';

interface VendorViewProps {
  orders: Order[];
  menuItems: MenuItem[];
  votingOptions?: VoteOption[];
  onUpdateStatus: (orderId: string, status: OrderStatus) => void;
  onSimulateIncomingOrder: (randomItem: MenuItem, customNote?: string) => void;
  onUpdateStock: (menuItemId: string, newStock: number) => void;
  onToggleAvailability: (menuItemId: string, available: boolean) => void;
  onSaveNoteTranslation?: (
    orderId: string,
    cartItemId: string,
    translatedNote: string,
    noteLanguage: string,
    noteAllergenAlert: string
  ) => void;
  onAddVotingOption?: (option: VoteOption) => Promise<void> | void;
  isAdminUser?: boolean;
  language: Language;
  activePromotions?: Promotion[];
  onBroadcastPromotion?: (promo: Promotion) => void;
  onDeletePromotion?: (id: string) => void;
  stalls?: FoodStall[];
  competitionDemoMode?: boolean;
  showLegacyWorkspace?: boolean;
  onExitLegacyWorkspace?: () => void;
  vendorTab?: VendorSectionTab;
  onChangeVendorTab?: (tab: VendorSectionTab) => void;
  onDemoStateChanged?: () => void;
  demoEpoch?: number;
}

export default function VendorView({
  orders,
  menuItems,
  votingOptions = [],
  onUpdateStatus,
  onSimulateIncomingOrder,
  onUpdateStock,
  onToggleAvailability,
  onSaveNoteTranslation,
  onAddVotingOption,
  isAdminUser = false,
  language,
  activePromotions = [],
  onBroadcastPromotion,
  onDeletePromotion,
  stalls = [],
  competitionDemoMode = false,
  showLegacyWorkspace: externalShowLegacy,
  onExitLegacyWorkspace,
  vendorTab = 'today',
  onChangeVendorTab,
  onDemoStateChanged,
  demoEpoch = 0
}: VendorViewProps) {
  const { t, translateData } = useTranslation(language);

  // Active navigation tab inside Vendor View
  const [internalShowLegacy, setInternalShowLegacy] = useState<boolean>(false);
  const showLegacyWorkspace = externalShowLegacy ?? internalShowLegacy;
  const setShowLegacyWorkspace = (next: boolean) => {
    setInternalShowLegacy(next);
    if (!next) onExitLegacyWorkspace?.();
  };
  const [internalVendorTab, setInternalVendorTab] = useState<'today' | 'open' | 'prepare' | 'insights'>('today');
  const activeVendorTab = onChangeVendorTab ? vendorTab : internalVendorTab;
  const handleVendorTabChange = onChangeVendorTab || setInternalVendorTab;

  const [activeNavTab, setActiveNavTab] = useState<'plan' | 'overview' | 'menu' | 'orders' | 'analytics' | 'settings'>(
    competitionDemoMode ? 'plan' : 'overview'
  );

  // Selected Stall Filter (or 'ทั้งหมด' / all)
  const [selectedStallFilter, setSelectedStallFilter] = useState<string>(
    competitionDemoMode ? 'ครัวเจ๊สมศรี อาหารตามสั่ง' : 'ทั้งหมด'
  );

  const activeDemoStall = useMemo(() => {
    const matched = stalls.find((s) => s.name === selectedStallFilter);
    return matched || stalls[0] || { id: 'stall_1', name: 'ครัวเจ๊สมศรี อาหารตามสั่ง' };
  }, [stalls, selectedStallFilter]);

  // Selected Date Filter in Overview (matching '7 พ.ย. 2567' in image)
  const [selectedDate, setSelectedDate] = useState<string>('today');
  const [isDatePickerOpen, setIsDatePickerOpen] = useState<boolean>(false);

  // Expanded POS view toggle (simulate full tablet / laptop viewport)
  const [isWidePosMode, setIsWidePosMode] = useState<boolean>(false);

  // Menu search query
  const [menuSearchQuery, setMenuSearchQuery] = useState<string>('');

  // Selected order filter for kitchen queue
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'pending' | 'cooking' | 'ready' | 'completed'>('all');

  // Promotion broadcast form state
  const [promoTitle, setPromoTitle] = useState<string>('');
  const [promoDescription, setPromoDescription] = useState<string>('');
  const [promoType, setPromoType] = useState<'discount' | 'coupon' | 'limited_offer'>('discount');
  const [selectedMenuItemId, setSelectedMenuItemId] = useState<string>('');
  const [discountValue, setDiscountValue] = useState<number>(10);
  const [promoPriceInput, setPromoPriceInput] = useState<number>(35);
  const [isGeneratingPromo, setIsGeneratingPromo] = useState<boolean>(false);
  const [promoAiError, setPromoAiError] = useState<string | null>(null);

  // AI Next-Day Food Forecast State
  const [tomorrowContext, setTomorrowContext] = useState<string>('วันเรียนปกติ');
  const [nextDayForecast, setNextDayForecast] = useState<NextDayForecastResponse | null>(null);
  const [isForecasting, setIsForecasting] = useState<boolean>(false);
  const [forecastError, setForecastError] = useState<string | null>(null);

  // Feature #4: AI Tomorrow Specials Creator State
  const [leftoverIngredients, setLeftoverIngredients] = useState<string>('');
  const [specialSuggestions, setSpecialSuggestions] = useState<TomorrowSpecialSuggestion[]>([]);
  const [specialStrategyNote, setSpecialStrategyNote] = useState<string>('');
  const [isSuggestingSpecials, setIsSuggestingSpecials] = useState<boolean>(false);
  const [specialsError, setSpecialsError] = useState<string | null>(null);
  const [publishedSpecialNames, setPublishedSpecialNames] = useState<Record<string, boolean>>({});
  const [editablePrices, setEditablePrices] = useState<Record<number, number>>({});
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);

  const promoAbortRef = useRef<AbortController | null>(null);
  const promoSeqRef = useRef(0);
  const forecastAbortRef = useRef<AbortController | null>(null);
  const forecastSeqRef = useRef(0);
  const specialsAbortRef = useRef<AbortController | null>(null);
  const specialsSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      promoAbortRef.current?.abort();
      forecastAbortRef.current?.abort();
      specialsAbortRef.current?.abort();
    };
  }, []);

  const uniqueStalls = useMemo(() => {
    return ['ทั้งหมด', ...Array.from(new Set(menuItems.map((item) => item.stallName)))];
  }, [menuItems]);

  // Filtered menu items by stall & search
  const filteredMenuItems = useMemo(() => {
    return menuItems.filter((item) => {
      const matchStall = selectedStallFilter === 'ทั้งหมด' || item.stallName === selectedStallFilter;
      const matchQuery = menuSearchQuery.trim() === '' || 
        item.name.toLowerCase().includes(menuSearchQuery.toLowerCase()) ||
        item.category.toLowerCase().includes(menuSearchQuery.toLowerCase());
      return matchStall && matchQuery;
    });
  }, [menuItems, selectedStallFilter, menuSearchQuery]);

  // Available menu items count
  const availableCount = useMemo(() => {
    return filteredMenuItems.filter((item) => item.available).length;
  }, [filteredMenuItems]);

  // Active kitchen orders
  const activeOrders = useMemo(() => {
    return orders.filter((order) => {
      const matchesStall = selectedStallFilter === 'ทั้งหมด' || order.stallName === selectedStallFilter;
      const isActive = order.paymentStatus === 'paid' && order.status !== 'completed' && order.status !== 'cancelled';
      return matchesStall && isActive;
    });
  }, [orders, selectedStallFilter]);

  const completedOrders = useMemo(() => {
    return orders.filter((order) => {
      const matchesStall = selectedStallFilter === 'ทั้งหมด' || order.stallName === selectedStallFilter;
      return order.status === 'completed';
    });
  }, [orders, selectedStallFilter]);

  // Revenue & calculations
  const totalRevenue = useMemo(() => {
    return orders
      .filter((o) => (selectedStallFilter === 'ทั้งหมด' || o.stallName === selectedStallFilter) && 
                     (o.status === 'completed' || o.paymentStatus === 'paid'))
      .reduce((sum, o) => sum + o.totalAmount, 0);
  }, [orders, selectedStallFilter]);

  // Mocked/Derived metrics matching the image:
  // Demand Today: 42 (↑ +35% จากเมื่อวาน)
  // Pre-orders: 28 (↑ +27%)
  // Available: 14 เมนู
  const demandTodayCount = 42 + activeOrders.length;
  const preOrdersCount = 28 + (orders.filter(o => o.status === 'pending').length);

  // Hourly demand distribution data for 08:00 - 14:00 (Matching image bar chart peak at 11:00-12:00)
  const hourlyDemandData = [
    { time: '08:00', count: 2, height: '8%', label: '2 จาน' },
    { time: '09:00', count: 8, height: '28%', label: '8 จาน' },
    { time: '10:00', count: 17, height: '60%', label: '17 จาน' },
    { time: '11:00', count: 27, height: '95%', label: '27 จาน (Peak)' },
    { time: '12:00', count: 15, height: '54%', label: '15 จาน' },
    { time: '13:00', count: 11, height: '40%', label: '11 จาน' },
    { time: '14:00', count: 4, height: '15%', label: '4 จาน' }
  ];

  // Top Voted popular dishes (Matching image: 1. ข้าวกะเพราไก่ : 18, 2. ข้าวหมูแดง : 12, 3. ผัดไทยกุ้งสด : 9)
  const topVotedDishes = useMemo(() => {
    // If votingOptions has data, merge or fallback to authentic requested menu ranking
    const baseline = [
      { id: 'v1', rank: 1, name: 'ข้าวกะเพราไก่', votes: 18, stall: 'ครัวเจ๊สมศรี อาหารตามสั่ง', badgeColor: 'bg-orange-50 text-orange-600 border-orange-200' },
      { id: 'v2', rank: 2, name: 'ข้าวหมูแดง', votes: 12, stall: 'ร้านข้าวมันไก่ VU', badgeColor: 'bg-orange-50 text-orange-600 border-orange-200' },
      { id: 'v3', rank: 3, name: 'ผัดไทยกุ้งสด', votes: 9, stall: 'ครัวเจ๊สมศรี อาหารตามสั่ง', badgeColor: 'bg-orange-50 text-orange-600 border-orange-200' },
      { id: 'v4', rank: 4, name: 'ข้าวมันไก่ต้ม+ทอด', votes: 7, stall: 'ร้านข้าวมันไก่ VU', badgeColor: 'bg-slate-50 text-slate-600 border-slate-200' },
      { id: 'v5', rank: 5, name: 'ก๋วยเตี๋ยวเรือเนื้อวากิว', votes: 6, stall: 'ก๋วยเตี๋ยวเรือมิตรภาพ', badgeColor: 'bg-slate-50 text-slate-600 border-slate-200' },
    ];

    if (votingOptions.length > 0) {
      // integrate live votes
      const sorted = [...votingOptions].sort((a, b) => b.votes - a.votes).slice(0, 3);
      if (sorted.length >= 3) {
        return [
          { id: sorted[0].id, rank: 1, name: sorted[0].name.length > 15 ? 'ข้าวกะเพราไก่' : sorted[0].name, votes: Math.max(18, sorted[0].votes), stall: sorted[0].stallName, badgeColor: 'bg-orange-50 text-orange-600 border-orange-200' },
          { id: sorted[1].id, rank: 2, name: sorted[1].name.length > 15 ? 'ข้าวหมูแดง' : sorted[1].name, votes: Math.max(12, sorted[1].votes), stall: sorted[1].stallName, badgeColor: 'bg-orange-50 text-orange-600 border-orange-200' },
          { id: sorted[2].id, rank: 3, name: sorted[2].name.length > 15 ? 'ผัดไทยกุ้งสด' : sorted[2].name, votes: Math.max(9, sorted[2].votes), stall: sorted[2].stallName, badgeColor: 'bg-orange-50 text-orange-600 border-orange-200' }
        ];
      }
    }
    return baseline;
  }, [votingOptions]);

  // Simulate an incoming order from a student
  const handleSimulate = () => {
    const candidates = selectedStallFilter === 'ทั้งหมด'
      ? menuItems.filter(i => i.available)
      : menuItems.filter(i => i.stallName === selectedStallFilter && i.available);

    if (candidates.length === 0) return;
    const item = candidates[Math.floor(Math.random() * candidates.length)];
    onSimulateIncomingOrder(item);
  };

  // Simulate an international student order with foreign note to test AI translation
  const handleSimulateForeignOrder = () => {
    const candidates = selectedStallFilter === 'ทั้งหมด'
      ? menuItems.filter(i => i.available)
      : menuItems.filter(i => i.stallName === selectedStallFilter && i.available);

    if (candidates.length === 0) return;
    const item = candidates[Math.floor(Math.random() * candidates.length)];
    const sampleNotes = [
      'No coriander, less oil, mild spicy please. Allergic to peanuts!',
      '不要香菜，少油少盐，微辣，不要放花生谢谢',
      'Extra crispy, no MSG, separate soup please',
      'ไม่ใส่ผักชี + No sugar, less ice please',
      'パクチー抜きで、あまり辛くしないでください'
    ];
    const randomNote = sampleNotes[Math.floor(Math.random() * sampleNotes.length)];
    onSimulateIncomingOrder(item, randomNote);
  };

  const handleLaunchPromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onBroadcastPromotion) return;

    const linkedItem = menuItems.find(item => item.id === selectedMenuItemId);
    if ((promoType === 'discount' || promoType === 'limited_offer') && !linkedItem) {
      setPromoAiError(language === 'th' ? 'กรุณาเลือกเมนูอาหารสำหรับโปรโมชั่น' : 'Please select a menu item.');
      return;
    }

    if (!promoTitle.trim()) {
      setPromoAiError(language === 'th' ? 'กรุณากรอกหัวข้อโปรโมชั่น' : 'Please enter promotion title.');
      return;
    }

    const defaultImages: Record<string, string> = {
      discount: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&q=80&w=500',
      coupon: 'https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&q=80&w=500',
      limited_offer: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&q=80&w=500'
    };

    const newPromo: Promotion = {
      id: `promo_${Date.now()}`,
      title: promoTitle.trim(),
      description: promoDescription.trim() || (linkedItem ? linkedItem.description : ''),
      stallName: linkedItem ? linkedItem.stallName : (selectedStallFilter !== 'ทั้งหมด' ? selectedStallFilter : 'KINRAI @ VU'),
      type: promoType,
      value: discountValue,
      originalPrice: linkedItem ? linkedItem.price : undefined,
      promoPrice: (promoType === 'discount' || promoType === 'limited_offer') && linkedItem ? promoPriceInput : undefined,
      menuItemId: linkedItem ? linkedItem.id : undefined,
      imageUrl: linkedItem ? linkedItem.image : defaultImages[promoType],
      tag: promoType === 'limited_offer' ? '⚡ นาทีทอง ⚡' : promoType === 'coupon' ? `คูปอง ฿${discountValue}` : `ลด ฿${discountValue}`,
      claimedBy: [],
      expiryTime: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()
    };

    onBroadcastPromotion(newPromo);
    setPromoTitle('');
    setPromoDescription('');
    setSelectedMenuItemId('');
    setPromoAiError(null);
    setPromoFeedback(language === 'th' ? '📢 ส่งบรอดแคสต์โปรโมชั่นสำเร็จ!' : 'Promotion broadcasted successfully!');
    setTimeout(() => setPromoFeedback(null), 4000);
  };

  const handleAiGeneratePromo = async () => {
    const linkedItem = menuItems.find(item => item.id === selectedMenuItemId);
    promoAbortRef.current?.abort();
    const controller = new AbortController();
    promoAbortRef.current = controller;
    const reqSeq = ++promoSeqRef.current;

    setIsGeneratingPromo(true);
    setPromoAiError(null);
    try {
      const result = await generateAiPromoCopy(
        {
          itemName: linkedItem?.name,
          stallName: linkedItem?.stallName || (selectedStallFilter !== 'ทั้งหมด' ? selectedStallFilter : 'KINRAI @ VU'),
          originalPrice: linkedItem?.price,
          promoPrice: promoPriceInput,
          promoType,
          discountValue,
          language,
        },
        { signal: controller.signal, clientRequestId: createClientRequestId('promo') }
      );
      if (reqSeq !== promoSeqRef.current) return;
      if (result.title) setPromoTitle(result.title);
      if (result.description) setPromoDescription(result.description);
    } catch (err) {
      if (reqSeq !== promoSeqRef.current || isAbortError(err)) return;
      setPromoAiError(formatAiRecoveryErrorMessage(err, 'ไม่สามารถสร้างข้อความด้วย AI ได้'));
    } finally {
      if (promoAbortRef.current === controller) {
        promoAbortRef.current = null;
      }
      if (reqSeq === promoSeqRef.current) {
        setIsGeneratingPromo(false);
      }
    }
  };

  const handleRunNextDayForecast = async (overrideContext?: string) => {
    const contextToUse = overrideContext !== undefined ? overrideContext : tomorrowContext;
    if (overrideContext !== undefined) {
      setTomorrowContext(overrideContext);
    }

    forecastAbortRef.current?.abort();
    const controller = new AbortController();
    forecastAbortRef.current = controller;
    const reqSeq = ++forecastSeqRef.current;

    setIsForecasting(true);
    setForecastError(null);

    try {
      const relevantOrders = orders
        .filter(
          (o) =>
            (selectedStallFilter === 'ทั้งหมด' || o.stallName === selectedStallFilter) &&
            o.status !== 'cancelled'
        )
        .map((o) => ({
          queueNumber: o.queueNumber,
          stallName: o.stallName,
          totalAmount: o.totalAmount,
          status: o.status,
          createdAt: o.createdAt,
          items: o.items.map((it) => ({
            name: it.menuItem.name,
            quantity: it.quantity,
            price: it.menuItem.price,
          })),
        }));

      const relevantStock = menuItems
        .filter((m) => selectedStallFilter === 'ทั้งหมด' || m.stallName === selectedStallFilter)
        .map((m) => ({
          name: m.name,
          stallName: m.stallName,
          price: m.price,
          stock: m.stock ?? 10,
          maxStock: m.maxStock ?? 20,
          available: m.available,
        }));

      const relevantVotes = votingOptions
        .filter((v) => selectedStallFilter === 'ทั้งหมด' || v.stallName === selectedStallFilter)
        .map((v) => ({
          name: v.name,
          stallName: v.stallName,
          price: v.price,
          votes: v.votes,
          preOrdersCount: v.preOrdersCount,
        }));

      const result = await fetchNextDayFoodForecast(
        {
          stallFilter: selectedStallFilter,
          tomorrowContext: contextToUse,
          language,
          todayOrders: relevantOrders,
          menuStock: relevantStock,
          votingData: relevantVotes,
        },
        { signal: controller.signal, clientRequestId: createClientRequestId('forecast') }
      );

      if (reqSeq !== forecastSeqRef.current) return;
      setNextDayForecast(result);
    } catch (err) {
      if (reqSeq !== forecastSeqRef.current || isAbortError(err)) return;
      setForecastError(formatAiRecoveryErrorMessage(err, 'ไม่สามารถคำนวณแผนอาหารพรุ่งนี้ด้วย AI ได้'));
    } finally {
      if (forecastAbortRef.current === controller) {
        forecastAbortRef.current = null;
      }
      if (reqSeq === forecastSeqRef.current) {
        setIsForecasting(false);
      }
    }
  };

  const handleGenerateSpecialSuggestions = async () => {
    specialsAbortRef.current?.abort();
    const controller = new AbortController();
    specialsAbortRef.current = controller;
    const reqSeq = ++specialsSeqRef.current;

    setIsSuggestingSpecials(true);
    setSpecialsError(null);
    try {
      const relevantOrders = orders
        .filter((o) => (selectedStallFilter === 'ทั้งหมด' || o.stallName === selectedStallFilter) && o.status !== 'cancelled')
        .map((o) => ({
          stallName: o.stallName,
          items: o.items.map((it) => ({ name: it.menuItem.name, quantity: it.quantity })),
        }));

      const relevantStock = menuItems
        .filter((m) => selectedStallFilter === 'ทั้งหมด' || m.stallName === selectedStallFilter)
        .map((m) => ({
          name: m.name,
          stallName: m.stallName,
          price: m.price,
          stock: m.stock ?? 10,
        }));

      const res = await suggestTomorrowSpecials(
        {
          stallFilter: selectedStallFilter,
          leftoverIngredients,
          language,
          todayOrders: relevantOrders,
          menuStock: relevantStock,
          existingVotingNames: votingOptions.map((v) => v.name),
        },
        { signal: controller.signal, clientRequestId: createClientRequestId('specials') }
      );

      if (reqSeq !== specialsSeqRef.current) return;
      setSpecialSuggestions(res.suggestions);
      setSpecialStrategyNote(res.strategyNote);
      const nextPrices: Record<number, number> = {};
      res.suggestions.forEach((s, idx) => {
        nextPrices[idx] = s.suggestedPrice;
      });
      setEditablePrices(nextPrices);
    } catch (err) {
      if (reqSeq !== specialsSeqRef.current || isAbortError(err)) return;
      setSpecialsError(formatAiRecoveryErrorMessage(err, 'ไม่สามารถคิดเมนูพิเศษด้วย AI ได้'));
    } finally {
      if (specialsAbortRef.current === controller) {
        specialsAbortRef.current = null;
      }
      if (reqSeq === specialsSeqRef.current) {
        setIsSuggestingSpecials(false);
      }
    }
  };

  const handlePublishSpecialToVote = async (suggestion: TomorrowSpecialSuggestion, idx: number) => {
    if (!onAddVotingOption) return;
    const finalPrice = editablePrices[idx] ?? suggestion.suggestedPrice;
    const newVoteOption: VoteOption = {
      id: `vote_ai_${Date.now()}_${idx}`,
      name: suggestion.name,
      stallName: suggestion.stallName,
      price: Math.max(20, Math.min(500, Number(finalPrice) || suggestion.suggestedPrice)),
      image: suggestion.image,
      votes: 0,
      preOrdersCount: 0,
      votedUsers: [],
      isAiSuggested: true,
      reason: suggestion.reason,
    };

    try {
      await onAddVotingOption(newVoteOption);
      setPublishedSpecialNames((prev) => ({ ...prev, [suggestion.name]: true }));
    } catch (err) {
      setSpecialsError(err instanceof Error ? err.message : 'ไม่สามารถส่งเข้าหน้าโหวตได้');
    }
  };

  if (competitionDemoMode && !showLegacyWorkspace) {
    return (
      <VendorReservationDashboard
        activeTab={activeVendorTab}
        onChangeTab={handleVendorTabChange}
        onDemoStateChanged={onDemoStateChanged}
        demoEpoch={demoEpoch}
      />
    );
  }

  return (
    <div className={`transition-all duration-300 ${isWidePosMode ? 'max-w-6xl -mx-4 sm:-mx-6' : 'w-full'}`}>
      {competitionDemoMode && showLegacyWorkspace && (
        <div className="mb-4 bg-amber-50 border border-amber-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-amber-900">
            โหมดเดิม (POS / คาดการณ์ยอดขาย) — แยกจากระบบเปิดรับจองหลัก
          </span>
          <button
            type="button"
            onClick={() => setShowLegacyWorkspace(false)}
            className="px-3 py-1.5 bg-[#0B1729] text-white rounded-xl font-semibold cursor-pointer"
          >
            กลับหน้าจัดการเปิดรับจองหลัก
          </button>
        </div>
      )}
      
      {/* 1. Infographic Header Banner (Directly matching user image) */}
      <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm relative overflow-hidden mb-5">
        <div className="absolute top-0 right-0 w-64 h-64 bg-orange-500/5 rounded-full blur-3xl pointer-events-none"></div>

        {/* Top brand row */}
        <div className="flex items-start justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3">
            {/* Orange circular storefront icon */}
            <div className="w-12 h-12 rounded-2xl bg-orange-500 text-white flex items-center justify-center shadow-lg shadow-orange-500/30 ring-4 ring-orange-100 shrink-0">
              <Store className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  VENDOR <span className="text-orange-500">VIEW</span>
                </h2>
              </div>
              <p className="text-xs sm:text-sm font-bold text-slate-500 tracking-wide mt-0.5">
                จาก Order สู่ Demand Insight
              </p>
            </div>
          </div>

          {/* Slogan pill matching top-right of image: "Brighter Day at VU" */}
          <div className="text-right shrink-0">
            <span className="inline-block text-xs sm:text-sm font-serif italic text-orange-500 font-bold border-b-2 border-orange-400 pb-0.5">
              Brighter Day at VU
            </span>
            <div className="mt-2 flex items-center gap-1.5 justify-end">
              <button
                id="btn-toggle-wide-pos"
                onClick={() => setIsWidePosMode(!isWidePosMode)}
                className="hidden md:flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-600 rounded-xl text-[10px] font-bold transition-all border border-slate-200 cursor-pointer"
                title={isWidePosMode ? 'สลับกลับโหมดปกติ' : 'ขยายจอ POS แล็ปท็อป'}
              >
                {isWidePosMode ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                <span>{isWidePosMode ? 'ย่อมุมมอง' : 'ขยายเต็มจอ Laptop'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 4 Feature Pills Checkmarks matching the user's poster */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 pt-4 border-t border-slate-100 relative z-10">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
            <div className="w-4 h-4 rounded-full bg-orange-500 text-white flex items-center justify-center text-[10px] shrink-0 shadow-xs">
              ✓
            </div>
            <span>เห็น Vote / Pre-order</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
            <div className="w-4 h-4 rounded-full bg-orange-500 text-white flex items-center justify-center text-[10px] shrink-0 shadow-xs">
              ✓
            </div>
            <span>อัปเดต Availability</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
            <div className="w-4 h-4 rounded-full bg-orange-500 text-white flex items-center justify-center text-[10px] shrink-0 shadow-xs">
              ✓
            </div>
            <span>เห็นจำนวนที่ต้องการ</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
            <div className="w-4 h-4 rounded-full bg-orange-500 text-white flex items-center justify-center text-[10px] shrink-0 shadow-xs">
              ✓
            </div>
            <span>ดู Actual Sales หลังมื้อ</span>
          </div>
        </div>

        {/* Banner: "ร้านเห็น Demand ก่อนตัดสินใจเตรียม" */}
        <div className="mt-3.5 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-100/60 p-3 rounded-2xl border border-orange-200/80 flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <BarChart3 className="w-4 h-4" />
            </div>
            <span className="text-xs sm:text-sm font-extrabold text-slate-850">
              ร้านเห็น Demand ก่อนตัดสินใจเตรียม
            </span>
          </div>
          <span className="text-[10px] font-bold text-orange-700 bg-white px-2.5 py-1 rounded-xl border border-orange-200 shadow-xs shrink-0">
            Zero Waste 🌿
          </span>
        </div>
      </div>

      {/* 2. Interactive Laptop Mockup Frame Container */}
      <div className="bg-[#18191c] rounded-3xl sm:rounded-[32px] p-2 sm:p-3 shadow-2xl border-4 border-[#2d2e33] text-white">
        
        {/* Top Laptop Bezel & Camera indicator */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-white/5">
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-[#27c93f]"></div>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>KINRAI POS v2.4 • Active Terminal</span>
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {selectedStallFilter}
          </div>
        </div>

        {/* Inner Laptop Screen Area: Sidebar + Main Content */}
        <div className="bg-[#1f2024] rounded-2xl sm:rounded-[24px] overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[560px]">
          
          {/* Sidebar Navigation (Matching dark theme sidebar with orange active tab) */}
          <div className="md:col-span-3 lg:col-span-3 bg-[#1e1f23] p-4 border-r border-white/5 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              {/* Brand Logo inside Laptop */}
              <div className="flex items-center gap-2.5 px-2 py-1">
                <div className="w-8 h-8 rounded-lg bg-orange-500 text-white font-extrabold flex items-center justify-center text-xs shadow-md">
                  VU
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black tracking-tight text-white truncate">KINRAI @ VU</h3>
                  <p className="text-[9px] text-orange-400 font-bold uppercase tracking-wider truncate">Vendor Portal</p>
                </div>
              </div>

              {/* Stall Selector inside Laptop */}
              <div className="bg-black/30 p-2.5 rounded-xl border border-white/5 space-y-1">
                <label className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">
                  แผงร้านค้าปัจจุบัน
                </label>
                <select
                  id="select-vendor-stall"
                  value={selectedStallFilter}
                  onChange={(e) => setSelectedStallFilter(e.target.value)}
                  className="w-full bg-[#2a2b31] text-xs font-bold text-white rounded-lg p-1.5 border border-white/10 focus:outline-none focus:border-orange-500"
                >
                  {uniqueStalls.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              {/* Sidebar Menu Items */}
              <nav className="space-y-1">
                {/* 0. Plan Tomorrow Hero (V02) */}
                <button
                  id="btn-tab-plan"
                  onClick={() => setActiveNavTab('plan')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeNavTab === 'plan'
                      ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md shadow-orange-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Sparkles className="w-4 h-4" />
                    <span>แผนพรุ่งนี้ (C+R)</span>
                  </div>
                  <span className="text-[9px] bg-white/15 px-1.5 py-0.5 rounded font-black text-amber-300">
                    HERO
                  </span>
                </button>

                {/* 1. ภาพรวม / Today Queue */}
                <button
                  id="btn-tab-overview"
                  onClick={() => setActiveNavTab('overview')}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeNavTab === 'overview'
                      ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md shadow-orange-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>{competitionDemoMode ? 'คิววันนี้ & รอบรับ' : 'ภาพรวม'}</span>
                </button>

                {/* 2. เมนู & กำลังผลิต (Capacity V03) */}
                <button
                  id="btn-tab-menu"
                  onClick={() => setActiveNavTab('menu')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeNavTab === 'menu'
                      ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md shadow-orange-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Utensils className="w-4 h-4" />
                    <span>{competitionDemoMode ? 'โควตา & เมนู' : 'เมนู'}</span>
                  </div>
                  <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded-md text-slate-300">
                    {availableCount}
                  </span>
                </button>

                {/* 3. คำสั่งซื้อ (Orders) */}
                <button
                  id="btn-tab-orders"
                  onClick={() => setActiveNavTab('orders')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeNavTab === 'orders'
                      ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md shadow-orange-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <ChefHat className="w-4 h-4" />
                    <span>คำสั่งซื้อ</span>
                  </div>
                  {activeOrders.length > 0 && (
                    <span className="text-[10px] bg-amber-500 text-slate-900 font-extrabold px-1.5 py-0.5 rounded-full">
                      {activeOrders.length}
                    </span>
                  )}
                </button>

                {/* 4. สถิติ & ปิดยอด (Close Day V04 & Insights V05) */}
                <button
                  id="btn-tab-analytics"
                  onClick={() => setActiveNavTab('analytics')}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeNavTab === 'analytics'
                      ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md shadow-orange-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <TrendingUp className="w-4 h-4" />
                  <span>{competitionDemoMode ? 'ปิดยอด & สถิติ' : 'สถิติ'}</span>
                </button>

                {/* 5. ตั้งค่า (Settings) */}
                <button
                  id="btn-tab-settings"
                  onClick={() => setActiveNavTab('settings')}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeNavTab === 'settings'
                      ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md shadow-orange-600/30'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Sliders className="w-4 h-4" />
                  <span>ตั้งค่า</span>
                </button>
              </nav>
            </div>

            {/* Quick simulate action button in sidebar */}
            <div className="pt-3 border-t border-white/5">
              <button
                id="btn-vendor-simulate-order"
                onClick={handleSimulate}
                className="w-full py-2 px-3 bg-white/10 hover:bg-white/20 text-orange-400 hover:text-orange-300 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer border border-white/10 active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>จำลองออเดอร์เข้า</span>
              </button>
            </div>
          </div>

          {/* Main Dashboard Screen (White/Slate background like in the image) */}
          <div className="md:col-span-9 lg:col-span-9 bg-white text-slate-800 p-4 sm:p-6 overflow-y-auto max-h-[720px] flex flex-col justify-between">
            
            {/* TAB 0: แผนพรุ่งนี้ HERO (V02 Deterministic C + R = D & Gemini Read-Only Explainer) */}
            {activeNavTab === 'plan' && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div>
                  <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    V02 · วางแผนเตรียมอาหารและโควตา (Demand + Capacity)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    คำนวณแบบ Deterministic จากยอดจองยืนยันที่ตัดรอบ 09:00 น. + ฐานประวัติวันเดียวกัน · ใช้ AI อธิบายอย่างเดียวโดยไม่แก้ตัวเลข
                  </p>
                </div>
                <VendorPlanningPanel
                  section="plan"
                  stallId={activeDemoStall.id}
                  stallName={activeDemoStall.name}
                  serviceDate={DEFAULT_DEMO_SERVICE_DATE}
                  language={language}
                  onDemoStateChanged={onDemoStateChanged}
                />
              </div>
            )}

            {/* TAB 1: ภาพรวม / คิววันนี้ */}
            {activeNavTab === 'overview' && competitionDemoMode && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <div>
                  <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    V01 · คิวหน้าร้านและภาระงานตามรอบเวลา
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ติดตามคิวจองล่วงหน้าแบบเรียลไทม์แยกตามรอบ 10 นาที และอัปเดตสถานะปรุง-พร้อมรับ-ส่งมอบ
                  </p>
                </div>
                <VendorPlanningPanel
                  section="today"
                  stallId={activeDemoStall.id}
                  stallName={activeDemoStall.name}
                  serviceDate={DEFAULT_DEMO_SERVICE_DATE}
                  language={language}
                  onDemoStateChanged={onDemoStateChanged}
                />
              </div>
            )}

            {activeNavTab === 'overview' && !competitionDemoMode && (
              <div className="space-y-6 animate-in fade-in duration-200">
                
                {/* Header Row: "ภาพรวมวันนี้" + Date Dropdown ("7 พ.ย. 2567 ▾") */}
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    ภาพรวมวันนี้
                  </h3>

                  {/* Date Selector Dropdown (Matching '7 พ.ย. 2567 ▾' in photo) */}
                  <div className="relative">
                    <button
                      id="btn-date-picker-toggle"
                      onClick={() => setIsDatePickerOpen(!isDatePickerOpen)}
                      className="flex items-center gap-2 px-3.5 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 shadow-xs cursor-pointer transition-all"
                    >
                      <Calendar className="w-3.5 h-3.5 text-orange-500" />
                      <span>{selectedDate === 'today' ? '7 พ.ย. 2567' : selectedDate === 'tomorrow' ? '8 พ.ย. 2567 (พรุ่งนี้)' : '6 พ.ย. 2567 (เมื่อวาน)'}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    </button>

                    {isDatePickerOpen && (
                      <div className="absolute right-0 top-full mt-1.5 w-48 bg-white rounded-2xl shadow-xl border border-slate-100 py-1.5 z-30 animate-in fade-in zoom-in-95">
                        <button
                          onClick={() => { setSelectedDate('yesterday'); setIsDatePickerOpen(false); }}
                          className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                        >
                          6 พ.ย. 2567 (เมื่อวาน)
                        </button>
                        <button
                          onClick={() => { setSelectedDate('today'); setIsDatePickerOpen(false); }}
                          className="w-full text-left px-3.5 py-2 text-xs font-bold text-orange-600 bg-orange-50/50"
                        >
                          7 พ.ย. 2567 (วันนี้ - กำลังขาย)
                        </button>
                        <button
                          onClick={() => { setSelectedDate('tomorrow'); setIsDatePickerOpen(false); }}
                          className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                        >
                          8 พ.ย. 2567 (พรุ่งนี้ - เตรียมวัตถุดิบ)
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* 3 Metric Cards (Matching the image top cards) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  
                  {/* Card 1: Demand Today */}
                  <div className="bg-[#fff9f6] border border-orange-100/80 rounded-2xl p-4.5 shadow-xs flex flex-col justify-between space-y-2">
                    <p className="text-xs font-bold text-slate-600">Demand Today</p>
                    <div className="flex items-baseline justify-between">
                      <span className="text-4xl font-black text-orange-600 tracking-tight">
                        {demandTodayCount}
                      </span>
                    </div>
                    <p className="text-[11px] font-bold text-emerald-600 flex items-center gap-0.5">
                      <span>↑ +35%</span>
                      <span className="text-slate-500 font-medium">จากเมื่อวาน</span>
                    </p>
                  </div>

                  {/* Card 2: Pre-orders */}
                  <div className="bg-[#fff9f6] border border-orange-100/80 rounded-2xl p-4.5 shadow-xs flex flex-col justify-between space-y-2">
                    <p className="text-xs font-bold text-slate-600">Pre-orders</p>
                    <div className="flex items-baseline justify-between">
                      <span className="text-4xl font-black text-orange-600 tracking-tight">
                        {preOrdersCount}
                      </span>
                    </div>
                    <p className="text-[11px] font-bold text-emerald-600 flex items-center gap-0.5">
                      <span>↑ +27%</span>
                    </p>
                  </div>

                  {/* Card 3: Available */}
                  <div className="bg-[#fff9f6] border border-orange-100/80 rounded-2xl p-4.5 shadow-xs flex flex-col justify-between space-y-2">
                    <p className="text-xs font-bold text-slate-600">Available</p>
                    <div className="flex items-baseline justify-between">
                      <span className="text-4xl font-black text-orange-600 tracking-tight">
                        {availableCount || 14}
                      </span>
                    </div>
                    <p className="text-[11px] font-bold text-slate-500">
                      เมนู
                    </p>
                  </div>

                </div>

                {/* Lower Section: Two Columns (Demand ตามช่วงเวลา & เมนูยอดนิยม Vote) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  
                  {/* Left Column (7 cols): Demand ตามช่วงเวลา (Hourly bar chart) */}
                  <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-100 shadow-xs p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-extrabold text-slate-850">
                        Demand ตามช่วงเวลา
                      </h4>
                      <span className="text-[10px] text-slate-400 font-bold">
                        Peak: 11:00 - 12:00
                      </span>
                    </div>

                    {/* Bar Chart matching mockup graph */}
                    <div className="pt-2">
                      <div className="h-44 flex items-end justify-between gap-2 border-b border-slate-200 pb-2 relative">
                        {/* Grid lines */}
                        <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-20">
                          <div className="border-b border-dashed border-slate-400 w-full"></div>
                          <div className="border-b border-dashed border-slate-400 w-full"></div>
                          <div className="border-b border-dashed border-slate-400 w-full"></div>
                          <div className="border-b border-slate-300 w-full"></div>
                        </div>

                        {/* Bars for 08:00, 09:00, 10:00, 11:00, 12:00, 13:00, 14:00 */}
                        {hourlyDemandData.map((item) => (
                          <div key={item.time} className="flex-1 flex flex-col items-center h-full justify-end group relative z-10">
                            {/* Hover tooltip */}
                            <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-7 bg-slate-900 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap pointer-events-none">
                              {item.label}
                            </div>
                            {/* Bar element */}
                            <div
                              style={{ height: item.height }}
                              className={`w-full max-w-[28px] rounded-t-lg transition-all duration-300 cursor-pointer ${
                                item.time === '11:00'
                                  ? 'bg-gradient-to-t from-orange-600 to-orange-500 shadow-md shadow-orange-500/30'
                                  : 'bg-gradient-to-t from-orange-400/80 to-orange-300 hover:from-orange-500 hover:to-orange-400'
                              }`}
                            ></div>
                          </div>
                        ))}
                      </div>

                      {/* X-axis time labels */}
                      <div className="flex justify-between text-[10px] font-bold text-slate-400 pt-2 px-1">
                        {hourlyDemandData.map(item => (
                          <span key={item.time}>{item.time}</span>
                        ))}
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl flex items-center justify-between">
                      <span className="font-semibold">💡 แนะนำการเตรียม:</span>
                      <span className="text-orange-600 font-bold">หุงข้าวสารเพิ่ม 1 หม้อใหญ่ก่อน 10:30 น.</span>
                    </div>
                  </div>

                  {/* Right Column (5 cols): เมนูยอดนิยม (Vote) - Matching ranked table in image */}
                  <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-100 shadow-xs p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-extrabold text-slate-850">
                        เมนูยอดนิยม (Vote)
                      </h4>
                      <span className="text-[10px] text-orange-500 font-bold">
                        โหวตจากนักศึกษา
                      </span>
                    </div>

                    {/* Ranking List */}
                    <div className="space-y-2 pt-1">
                      {topVotedDishes.map((dish) => (
                        <div
                          key={dish.id}
                          className="flex items-center justify-between p-2.5 rounded-xl hover:bg-orange-50/50 transition-colors border border-slate-100"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {/* Rank badge */}
                            <span className="w-5 h-5 rounded-lg bg-orange-100 text-orange-700 font-black text-xs flex items-center justify-center shrink-0">
                              {dish.rank}
                            </span>
                            <span className="text-xs font-bold text-slate-800 truncate">
                              {dish.name}
                            </span>
                          </div>
                          <span className="text-xs font-black text-slate-900 shrink-0 ml-2">
                            {dish.votes}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Button to view all votes / switch to menu management */}
                    <button
                      onClick={() => setActiveNavTab('menu')}
                      className="w-full py-2 bg-orange-50 hover:bg-orange-100 text-orange-600 rounded-xl text-xs font-bold text-center transition-colors cursor-pointer"
                    >
                      จัดการสต็อกเมนูยอดนิยม →
                    </button>
                  </div>

                </div>

                {/* Quick Order Dispatch & AI Next-Day Forecast bar */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-slate-900 text-white rounded-2xl p-4 flex items-center justify-between gap-3 shadow-md">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-orange-500 text-white flex items-center justify-center font-bold shrink-0">
                        🍳
                      </div>
                      <div className="min-w-0">
                        <h5 className="text-xs font-black text-white truncate">คิวห้องครัวที่ต้องปรุงขณะนี้</h5>
                        <p className="text-[10px] text-slate-300 truncate">มี {activeOrders.length} ออเดอร์รอปรุงสดใหม่</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveNavTab('orders')}
                      className="px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-black rounded-xl transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                    >
                      เปิดหน้าเตา →
                    </button>
                  </div>

                  <div className="bg-gradient-to-r from-orange-50 to-amber-50 border border-orange-200 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h5 className="text-xs font-black text-slate-900 truncate">AI คำนวณอาหารพรุ่งนี้</h5>
                        <p className="text-[10px] text-slate-600 truncate">คำนวณจำนวนจาน & วัตถุดิบจากยอดวันนี้</p>
                      </div>
                    </div>
                    <button
                      id="btn-overview-ai-forecast"
                      onClick={() => {
                        setActiveNavTab('analytics');
                        if (!nextDayForecast) {
                          void handleRunNextDayForecast();
                        }
                      }}
                      className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-amber-400 text-[11px] font-black rounded-xl transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                    >
                      คำนวณเลย ✨
                    </button>
                  </div>
                </div>

                {/* Quick Shortcut to Feature #4 AI Tomorrow Specials Creator */}
                <div className="bg-slate-900 text-white rounded-2xl p-4 flex items-center justify-between gap-3 border border-slate-800">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 font-black">
                      🗳️
                    </div>
                    <div className="min-w-0">
                      <h5 className="text-xs font-black text-white truncate">AI คิดเมนูพิเศษเข้าหน้าโหวตวันพรุ่งนี้</h5>
                      <p className="text-[10px] text-slate-300 truncate">สร้างเมนูใหม่จากวัตถุดิบคงเหลือ แล้วเผยแพร่ให้นักศึกษาโหวตทันที</p>
                    </div>
                  </div>
                  <button
                    id="btn-overview-ai-specials"
                    onClick={() => setActiveNavTab('menu')}
                    className="px-3 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black rounded-xl transition-all cursor-pointer shrink-0"
                  >
                    สร้างเมนู ✨
                  </button>
                </div>

                {!isAdminUser && (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-[11px] text-amber-800 font-semibold">
                    ℹ️ โหมดดูตัวอย่างสำหรับนักศึกษา: คุณสามารถทดสอบ AI คำนวณ/สร้างเมนู และจำลองออเดอร์ของตัวเองได้ ส่วนการแก้ไขสต็อกส่วนกลาง เผยแพร่หน้าโหวต บรอดแคสต์โปรฯ และจัดการออเดอร์ร้านทั้งหมด ต้องเข้าสู่ระบบด้วยบัญชีผู้ดูแลร้านค้า (<span className="font-black">kirati_san@vu.ac.th</span>)
                  </div>
                )}

              </div>
            )}

            {/* TAB 2: เมนู & กำลังการผลิต (CAPACITY V03 + MENU AVAILABILITY) */}
            {activeNavTab === 'menu' && (
              <div className="space-y-5 animate-in fade-in duration-200">
                <VendorPlanningPanel
                  section="capacity"
                  stallId={activeDemoStall.id}
                  stallName={activeDemoStall.name}
                  serviceDate={DEFAULT_DEMO_SERVICE_DATE}
                  language={language}
                  onDemoStateChanged={onDemoStateChanged}
                />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <h3 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
                      <Utensils className="w-5 h-5 text-orange-500" />
                      <span>อัปเดต Availability & สต็อกวัตถุดิบ (Firebase Sandbox)</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      เปิด/ปิด เมนูหมด หรือพร้อมขายทันที เพื่อไม่ให้นักศึกษารอนาน
                    </p>
                  </div>

                  {/* Search box */}
                  <div className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="ค้นหาชื่อเมนู..."
                      value={menuSearchQuery}
                      onChange={(e) => setMenuSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-orange-500"
                    />
                  </div>
                </div>

                {/* Feature #4: AI Tomorrow Specials Creator */}
                <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-orange-950 text-white rounded-3xl p-4.5 border border-slate-800 shadow-lg space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <h4 className="text-sm font-black flex items-center gap-2 text-white">
                        <Sparkles className="w-4 h-4 text-amber-400" />
                        <span>AI คิดเมนูพิเศษวันพรุ่งนี้ → ส่งเข้าหน้าโหวต (Zero Waste)</span>
                      </h4>
                      <p className="text-[11px] text-slate-300">
                        ให้ AI ช่วยคิดเมนูพิเศษจากวัตถุดิบคงเหลือหรือยอดนิยม แล้วกดส่งเข้าหน้าโหวตให้นักศึกษาโหวตและสั่งจองล่วงหน้าได้ทันที
                      </p>
                    </div>
                    <button
                      id="btn-generate-ai-specials"
                      type="button"
                      disabled={isSuggestingSpecials}
                      onClick={() => void handleGenerateSpecialSuggestions()}
                      className="px-3.5 py-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {isSuggestingSpecials ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      <span>{isSuggestingSpecials ? 'กำลังคิดเมนู...' : 'ให้ AI คิดเมนูพิเศษ'}</span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="input-leftover-ingredients"
                      type="text"
                      value={leftoverIngredients}
                      onChange={(e) => setLeftoverIngredients(e.target.value)}
                      placeholder="ระบุวัตถุดิบที่อยากระบาย/เหลือวันนี้ (ไม่บังคับ) เช่น หมูกรอบเหลือ, ไข่ไก่, กะทิ..."
                      className="flex-1 bg-slate-950/60 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-orange-400"
                    />
                  </div>

                  {specialsError && (
                    <div className="bg-red-500/20 border border-red-400/40 text-red-200 rounded-xl p-2.5 text-xs font-semibold">
                      {specialsError}
                    </div>
                  )}

                  {specialStrategyNote && (
                    <p className="text-[11px] text-amber-300 font-semibold bg-white/5 border border-white/10 rounded-xl px-3 py-2">
                      💡 {specialStrategyNote}
                    </p>
                  )}

                  {specialSuggestions.length > 0 && (
                    <div className="grid grid-cols-1 gap-2.5">
                      {specialSuggestions.map((s, idx) => {
                        const isPublished = Boolean(
                          publishedSpecialNames[s.name] ||
                          votingOptions.some((v) => v.name === s.name)
                        );
                        return (
                          <div
                            key={`${s.name}-${idx}`}
                            className="bg-white text-slate-800 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-slate-200"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <img
                                src={s.image}
                                alt={s.name}
                                className="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-100"
                              />
                              <div className="min-w-0 space-y-0.5">
                                <span className="text-[9px] font-black text-orange-600 uppercase">
                                  🏪 {s.stallName}
                                </span>
                                <h5 className="text-xs font-black text-slate-900 truncate">{s.name}</h5>
                                <p className="text-[10.5px] text-slate-500 line-clamp-2">{s.reason}</p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 justify-end">
                              <div className="flex items-center gap-1 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200">
                                <span className="text-[10px] font-bold text-slate-500">฿</span>
                                <input
                                  type="number"
                                  min={20}
                                  max={500}
                                  value={editablePrices[idx] ?? s.suggestedPrice}
                                  onChange={(e) =>
                                    setEditablePrices((prev) => ({
                                      ...prev,
                                      [idx]: Math.max(20, Number(e.target.value) || s.suggestedPrice),
                                    }))
                                  }
                                  className="w-12 bg-transparent text-xs font-black text-slate-900 focus:outline-none text-center"
                                />
                              </div>

                              <button
                                id={`btn-publish-ai-special-${idx}`}
                                type="button"
                                disabled={isPublished || !onAddVotingOption}
                                onClick={() => void handlePublishSpecialToVote(s, idx)}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 transition-all cursor-pointer ${
                                  isPublished
                                    ? 'bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-default'
                                    : 'bg-slate-900 hover:bg-slate-800 text-amber-400'
                                }`}
                              >
                                {isPublished ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                                <span>{isPublished ? 'ส่งเข้าโหวตแล้ว' : 'ส่งเข้าหน้าโหวต'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Menu items grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[500px] overflow-y-auto pr-1">
                  {filteredMenuItems.map((item) => (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-2xl border transition-all flex items-center gap-3 ${
                        item.available
                          ? 'bg-white border-slate-200 shadow-xs'
                          : 'bg-slate-50 border-slate-200 opacity-60'
                      }`}
                    >
                      {/* Food image */}
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-100"
                      />

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-1">
                          <h4 className="text-xs font-bold text-slate-900 truncate">
                            {item.name}
                          </h4>
                          <span className="text-xs font-black text-orange-600 shrink-0">
                            ฿{item.price}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 truncate">
                          {item.stallName}
                        </p>

                        {/* Availability Toggle Button */}
                        <div className="flex items-center justify-between pt-1">
                          <button
                            id={`btn-toggle-avail-${item.id}`}
                            onClick={() => onToggleAvailability(item.id, !item.available)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer ${
                              item.available
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${item.available ? 'bg-emerald-500' : 'bg-red-500'}`}></span>
                            <span>{item.available ? 'พร้อมขาย' : 'ของหมด'}</span>
                          </button>

                          <div className="flex items-center gap-1 text-[10px] text-slate-500 font-bold">
                            <span>สต็อก:</span>
                            <button
                              onClick={() => onUpdateStock(item.id, Math.max(0, (item.stock ?? 20) - 1))}
                              className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center cursor-pointer"
                            >
                              -
                            </button>
                            <span className="w-5 text-center font-black text-slate-800">
                              {item.stock ?? 20}
                            </span>
                            <button
                              onClick={() => onUpdateStock(item.id, (item.stock ?? 20) + 5)}
                              className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: คำสั่งซื้อ (ORDERS / KITCHEN PIPELINE) */}
            {activeNavTab === 'orders' && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <VendorPlanningPanel
                  section="today"
                  stallId={activeDemoStall.id}
                  stallName={activeDemoStall.name}
                  serviceDate={DEFAULT_DEMO_SERVICE_DATE}
                  language={language}
                  onDemoStateChanged={onDemoStateChanged}
                />

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                  <div>
                    <h3 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
                      <ChefHat className="w-5 h-5 text-orange-500" />
                      <span>คิวออเดอร์ Realtime (Firestore Sandbox)</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      อัปเดตสถานะการปรุงและแจ้งเตือนนักศึกษามารับอาหาร
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      id="btn-vendor-simulate-foreign-order"
                      onClick={handleSimulateForeignOrder}
                      className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer active:scale-95"
                      title="จำลองออเดอร์จากนักศึกษาต่างชาติเพื่อทดสอบ AI แปลหมายเหตุ"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>จำลองออเดอร์ต่างชาติ (AI แปล)</span>
                    </button>
                    <button
                      onClick={handleSimulate}
                      className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>จำลองออเดอร์ใหม่</span>
                    </button>
                  </div>
                </div>

                {/* Filter Tabs */}
                <div className="flex gap-2 border-b border-slate-100 pb-2">
                  {(['all', 'pending', 'cooking', 'ready', 'completed'] as const).map(st => (
                    <button
                      key={st}
                      onClick={() => setOrderStatusFilter(st)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                        orderStatusFilter === st
                          ? 'bg-orange-500 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st === 'all' ? 'ทั้งหมด' : st === 'pending' ? 'รอปรุง' : st === 'cooking' ? 'กำลังปรุง' : st === 'ready' ? 'พร้อมรับ' : 'เสร็จสิ้น'}
                    </button>
                  ))}
                </div>

                {/* Orders list */}
                <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                  {orders
                    .filter(o => selectedStallFilter === 'ทั้งหมด' || o.stallName === selectedStallFilter)
                    .filter(o => orderStatusFilter === 'all' || o.status === orderStatusFilter)
                    .length === 0 ? (
                      <div className="text-center py-12 text-slate-400 space-y-2">
                        <p className="text-2xl">🍲</p>
                        <p className="text-xs font-bold">ไม่มีรายการคำสั่งซื้อในหมวดนี้</p>
                        <button
                          onClick={handleSimulate}
                          className="text-xs text-orange-600 font-bold underline cursor-pointer"
                        >
                          กดที่นี่เพื่อจำลองออเดอร์ใหม่
                        </button>
                      </div>
                    ) : (
                      orders
                        .filter(o => selectedStallFilter === 'ทั้งหมด' || o.stallName === selectedStallFilter)
                        .filter(o => orderStatusFilter === 'all' || o.status === orderStatusFilter)
                        .map((order) => (
                          <div
                            key={order.id}
                            className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3"
                          >
                            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                              <div className="flex items-center gap-2">
                                <span className="px-2.5 py-0.5 rounded-lg bg-orange-100 text-orange-800 font-black text-xs">
                                  คิว #{order.queueNumber}
                                </span>
                                <span className="text-xs font-bold text-slate-500">
                                  {order.note || 'นักศึกษา (Student)'}
                                </span>
                              </div>
                              <span className="text-xs font-black text-slate-900">
                                ฿{order.totalAmount}
                              </span>
                            </div>

                            <div className="space-y-2.5 divide-y divide-slate-100">
                              {order.items.map((it, idx) => (
                                <div key={it.id || idx} className="pt-2 first:pt-0 space-y-1.5">
                                  <div className="flex justify-between text-xs text-slate-800 font-bold">
                                    <span>{it.quantity}x {it.menuItem.name}</span>
                                    <span className="text-slate-500">฿{it.menuItem.price * it.quantity}</span>
                                  </div>
                                  {it.selectedOptions && it.selectedOptions.length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                      {it.selectedOptions.map((opt) => (
                                        <span
                                          key={opt.name}
                                          className="bg-slate-100 text-slate-600 text-[10px] px-1.5 py-0.5 rounded font-semibold border border-slate-200"
                                        >
                                          {opt.name}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                  {it.notes && (
                                    <TranslatedNoteBadge
                                      orderId={order.id}
                                      item={it}
                                      language={language}
                                      onSaveTranslation={onSaveNoteTranslation}
                                    />
                                  )}
                                </div>
                              ))}
                            </div>

                            {/* Action status buttons */}
                            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                              {order.status === 'pending' && (
                                <button
                                  onClick={() => onUpdateStatus(order.id, 'cooking')}
                                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold cursor-pointer transition-all"
                                >
                                  🍳 เริ่มปรุงอาหาร
                                </button>
                              )}
                              {order.status === 'cooking' && (
                                <button
                                  onClick={() => onUpdateStatus(order.id, 'ready')}
                                  className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold cursor-pointer transition-all"
                                >
                                  🔔 ปรุงเสร็จแล้ว (เรียกรับ)
                                </button>
                              )}
                              {order.status === 'ready' && (
                                <button
                                  onClick={() => onUpdateStatus(order.id, 'completed')}
                                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer transition-all"
                                >
                                  ✅ มอบอาหารเรียบร้อย
                                </button>
                              )}
                              {order.status === 'completed' && (
                                <span className="text-xs text-emerald-600 font-bold flex items-center gap-1">
                                  <Check className="w-3.5 h-3.5" /> เสร็จสิ้นแล้ว
                                </span>
                              )}
                            </div>
                          </div>
                        ))
                    )}
                </div>
              </div>
            )}

            {/* TAB 4: สถิติ & DEMAND INSIGHT (V04 CLOSE DAY + V05 SCENARIO) */}
            {activeNavTab === 'analytics' && (
              <div className="space-y-5 animate-in fade-in duration-200">
                <VendorPlanningPanel
                  section="insights"
                  stallId={activeDemoStall.id}
                  stallName={activeDemoStall.name}
                  serviceDate={DEFAULT_DEMO_SERVICE_DATE}
                  language={language}
                  onDemoStateChanged={onDemoStateChanged}
                />

                <div className="pt-2 border-t border-slate-100">
                  <h3 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-orange-500" />
                    <span>Demand Insight & การคำนวณเพิ่มเติม</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    เชื่อมโยงข้อมูลคิวขายจริงกับเครื่องมือวางแผน AI เสริม
                  </p>
                </div>

                {/* Actual Sales vs Pilot Evidence Status Card (No unverified claims) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-sm space-y-3">
                    <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest">
                      ยอดขายจาก Firestore Sandbox
                    </p>
                    <h4 className="text-3xl font-black text-amber-400 tabular-nums">
                      ฿{totalRevenue.toLocaleString()}
                    </h4>
                    <div className="pt-2 border-t border-white/10 flex justify-between text-xs text-slate-300">
                      <span>ออเดอร์เสร็จสิ้น:</span>
                      <span className="font-bold text-white tabular-nums">{completedOrders.length} บิล</span>
                    </div>
                  </div>

                  <div className="bg-orange-50 border border-orange-200 text-slate-900 p-5 rounded-2xl space-y-3">
                    <p className="text-[10px] text-orange-700 uppercase font-black tracking-widest">
                      สถานะความแม่นยำภาคสนาม
                    </p>
                    <h4 className="text-lg font-black text-slate-900">
                      รอการทดสอบภาคสนาม 30–90 วัน
                    </h4>
                    <div className="pt-2 border-t border-orange-200/70 flex justify-between text-xs text-slate-600">
                      <span>ตัวชี้วัดเป้าหมาย:</span>
                      <span className="font-bold text-orange-700">WAPE · Waste · Unmet Requests</span>
                    </div>
                  </div>
                </div>

                {/* AI Next-Day Food & Ingredient Calculator (Based on Today's Data) */}
                <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-orange-950 text-white rounded-3xl p-5 shadow-lg border border-slate-800 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0">
                          <Sparkles className="w-4 h-4" />
                        </span>
                        <h4 className="text-base font-black text-white">
                          AI คำนวณอาหารของวันพรุ่งนี้ (จากข้อมูลวันนี้)
                        </h4>
                      </div>
                      <p className="text-xs text-slate-300">
                        วิเคราะห์จากออเดอร์วันนี้ ({orders.filter(o => (selectedStallFilter === 'ทั้งหมด' || o.stallName === selectedStallFilter) && o.status !== 'cancelled').length} บิล), สต็อกที่ถูกใช้ไปจริง และผลโหวต/Pre-order ของวันพรุ่งนี้
                      </p>
                    </div>

                    <button
                      id="btn-run-ai-next-day-forecast"
                      type="button"
                      disabled={isForecasting}
                      onClick={() => void handleRunNextDayForecast()}
                      className="px-4 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-50 text-white font-black rounded-2xl text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer transition-all active:scale-95 shrink-0"
                    >
                      {isForecasting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>{isForecasting ? 'AI กำลังคำนวณ...' : 'คำนวณแผนอาหารพรุ่งนี้ (AI)'}</span>
                    </button>
                  </div>

                  {/* Tomorrow Context Input + Quick Scenario Chips */}
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-3 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <label className="text-[11px] font-bold text-amber-300 shrink-0">
                        บริบทวันพรุ่งนี้:
                      </label>
                      <input
                        id="input-tomorrow-context"
                        type="text"
                        value={tomorrowContext}
                        onChange={(e) => setTomorrowContext(e.target.value)}
                        placeholder="เช่น วันเรียนปกติ, ช่วงสอบกลางภาค, พยากรณ์ฝนตก..."
                        className="flex-1 bg-slate-950/60 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-orange-400"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['วันเรียนปกติ', 'ช่วงสอบ (คนแน่นช่วงเที่ยง)', 'พยากรณ์ฝนตก (เน้นสั่งหิ้ว)', 'วันศุกร์ (นักศึกษากลับบ้านเร็ว)'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          disabled={isForecasting}
                          onClick={() => void handleRunNextDayForecast(preset)}
                          className={`text-[10px] px-2.5 py-1 rounded-lg font-bold border transition-all cursor-pointer ${
                            tomorrowContext === preset
                              ? 'bg-orange-500 text-white border-orange-400'
                              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/15'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  {forecastError && (
                    <div className="bg-red-500/20 border border-red-400/40 text-red-200 rounded-2xl p-3 text-xs font-semibold">
                      {forecastError}
                    </div>
                  )}

                  {isForecasting && (
                    <div className="bg-white/5 border border-white/10 rounded-2xl p-6 text-center space-y-2">
                      <Loader2 className="w-6 h-6 animate-spin text-amber-400 mx-auto" />
                      <p className="text-xs font-bold text-slate-200">
                        Gemini AI กำลังประมวลผลยอดขายวันนี้ สต็อกคงเหลือ และคะแนนโหวตเพื่อคำนวณจำนวนจานและวัตถุดิบพรุ่งนี้...
                      </p>
                    </div>
                  )}

                  {!isForecasting && nextDayForecast && (
                    <div className="space-y-4 animate-in fade-in duration-200">
                      {/* KPI Summary */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="bg-white/10 border border-white/10 rounded-2xl p-3.5">
                          <p className="text-[10px] font-bold text-slate-300 uppercase">จำนวนจานที่ควรเตรียมพรุ่งนี้</p>
                          <p className="text-2xl font-black text-amber-400 mt-1">
                            {nextDayForecast.totalEstimatedDishes} จาน
                          </p>
                        </div>
                        <div className="bg-white/10 border border-white/10 rounded-2xl p-3.5">
                          <p className="text-[10px] font-bold text-slate-300 uppercase">คาดการณ์ยอดขายพรุ่งนี้</p>
                          <p className="text-2xl font-black text-emerald-400 mt-1">
                            ฿{nextDayForecast.estimatedRevenue.toLocaleString()}
                          </p>
                        </div>
                        <div className="bg-white/10 border border-white/10 rounded-2xl p-3.5">
                          <p className="text-[10px] font-bold text-slate-300 uppercase">ลดขยะอาหาร (Zero Waste)</p>
                          <p className="text-xs font-bold text-orange-200 mt-1 leading-snug">
                            🌿 {nextDayForecast.wasteReductionTip}
                          </p>
                        </div>
                      </div>

                      {/* AI Summary Insight */}
                      <div className="bg-white text-slate-800 rounded-2xl p-4 space-y-1.5">
                        <p className="text-[10px] font-black uppercase tracking-wider text-orange-600 flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>บทวิเคราะห์จาก AI (อิงข้อมูลวันนี้)</span>
                        </p>
                        <p className="text-xs font-semibold text-slate-700 leading-relaxed">
                          {nextDayForecast.summaryInsight}
                        </p>
                      </div>

                      {/* Dish-by-Dish Prep Forecast */}
                      <div className="bg-white text-slate-800 rounded-2xl p-4 space-y-3">
                        <h5 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                          <Utensils className="w-4 h-4 text-orange-500" />
                          <span>จำนวนอาหารรายเมนูที่แนะนำให้เตรียมพรุ่งนี้</span>
                        </h5>
                        <div className="space-y-2">
                          {nextDayForecast.dishForecasts.map((dish, idx) => (
                            <div
                              key={`${dish.menuName}-${idx}`}
                              className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h6 className="text-xs font-extrabold text-slate-900 truncate">
                                    {dish.menuName}
                                  </h6>
                                  <span
                                    className={`text-[9px] font-black px-1.5 py-0.5 rounded ${
                                      dish.confidence.toLowerCase().includes('high')
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : 'bg-amber-100 text-amber-700'
                                    }`}
                                  >
                                    มั่นใจ: {dish.confidence}
                                  </span>
                                </div>
                                <p className="text-[10px] text-slate-500 font-semibold">
                                  {dish.stallName} • {dish.todaySignal}
                                </p>
                                <p className="text-[10.5px] text-slate-600 leading-snug">
                                  {dish.reason}
                                </p>
                              </div>
                              <div className="bg-orange-500 text-white rounded-xl px-3 py-2 text-center shrink-0 min-w-[68px]">
                                <span className="text-base font-black block leading-none">
                                  {dish.tomorrowPrepQty}
                                </span>
                                <span className="text-[9px] font-bold">จาน</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Ingredient Prep Plan */}
                      <div className="bg-white text-slate-800 rounded-2xl p-4 space-y-3">
                        <h5 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                          <Package className="w-4 h-4 text-orange-500" />
                          <span>รายการวัตถุดิบที่ AI คำนวณให้เตรียม/จัดซื้อสำหรับพรุ่งนี้</span>
                        </h5>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {nextDayForecast.ingredientPlan.map((ing, idx) => (
                            <div
                              key={`${ing.ingredient}-${idx}`}
                              className="bg-orange-50/70 p-3 rounded-xl border border-orange-100 space-y-0.5"
                            >
                              <p className="text-xs font-black text-slate-900">{ing.ingredient}</p>
                              <p className="text-sm font-black text-orange-600">
                                {ing.amount} {ing.unit}
                              </p>
                              <p className="text-[10px] text-slate-500 leading-snug">{ing.note}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Raw Ingredients Prep Guide (Baseline Reference when AI forecast not yet run) */}
                {!nextDayForecast && !isForecasting && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-4.5 space-y-3">
                    <h4 className="text-sm font-extrabold text-slate-850 flex items-center gap-2">
                      <Package className="w-4 h-4 text-orange-500" />
                      <span>ค่าอ้างอิงวัตถุดิบพื้นฐาน (กดปุ่ม AI ด้านบนเพื่อคำนวณใหม่ตามข้อมูลวันนี้):</span>
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="bg-orange-50/70 p-3 rounded-xl border border-orange-100 text-center">
                        <span className="text-lg">🍗</span>
                        <p className="text-xs font-black text-slate-800 mt-1">เนื้อไก่สด</p>
                        <p className="text-[11px] font-bold text-orange-600">6.5 กิโลกรัม</p>
                      </div>
                      <div className="bg-orange-50/70 p-3 rounded-xl border border-orange-100 text-center">
                        <span className="text-lg">🍚</span>
                        <p className="text-xs font-black text-slate-800 mt-1">ข้าวหอมมะลิ</p>
                        <p className="text-[11px] font-bold text-orange-600">12 กิโลกรัม</p>
                      </div>
                      <div className="bg-orange-50/70 p-3 rounded-xl border border-orange-100 text-center">
                        <span className="text-lg">🥚</span>
                        <p className="text-xs font-black text-slate-800 mt-1">ไข่ไก่สด</p>
                        <p className="text-[11px] font-bold text-orange-600">45 ฟอง</p>
                      </div>
                      <div className="bg-orange-50/70 p-3 rounded-xl border border-orange-100 text-center">
                        <span className="text-lg">🌿</span>
                        <p className="text-xs font-black text-slate-800 mt-1">ใบกะเพราป่า</p>
                        <p className="text-[11px] font-bold text-orange-600">1.2 กิโลกรัม</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: ตั้งค่า (SETTINGS) & PROMOTIONS */}
            {activeNavTab === 'settings' && (
              <div className="space-y-5 animate-in fade-in duration-200">
                <div>
                  <h3 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                    <Sliders className="w-5 h-5 text-orange-500" />
                    <span>ตั้งค่าร้านค้า & บรอดแคสต์โปรโมชั่น</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    จัดการโปรโมชั่นส่วนลด ส่งแจ้งเตือนหานักศึกษาทุกคน
                  </p>
                </div>

                {/* Promo launcher form */}
                <form onSubmit={handleLaunchPromo} className="bg-white border border-slate-200 rounded-2xl p-4.5 space-y-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-orange-500" />
                      <span>สร้างโปรโมชั่น / เมนูพิเศษด่วน</span>
                    </h4>
                    <button
                      id="btn-vendor-ai-promo-copy"
                      type="button"
                      disabled={isGeneratingPromo}
                      onClick={() => void handleAiGeneratePromo()}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-amber-400 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer transition-all active:scale-95"
                    >
                      {isGeneratingPromo ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{isGeneratingPromo ? 'กำลังคิดข้อความ...' : 'ให้ AI ช่วยคิดข้อความโปรฯ'}</span>
                    </button>
                  </div>

                  {promoAiError && (
                    <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                      {promoAiError}
                    </div>
                  )}

                  {promoFeedback && (
                    <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 font-bold">
                      {promoFeedback}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">เลือกเมนูอาหาร</label>
                      <select
                        value={selectedMenuItemId}
                        onChange={(e) => setSelectedMenuItemId(e.target.value)}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      >
                        <option value="">-- เลือกเมนู --</option>
                        {filteredMenuItems.map(m => (
                          <option key={m.id} value={m.id}>{m.name} (฿{m.price})</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">หัวข้อโปรโมชั่น</label>
                      <input
                        type="text"
                        placeholder="เช่น นาทีทองลดพิเศษมื้อเที่ยง!"
                        value={promoTitle}
                        onChange={(e) => setPromoTitle(e.target.value)}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">คำอธิบายโปรโมชั่น</label>
                    <input
                      type="text"
                      placeholder="ข้อความเชิญชวนนักศึกษา (กดปุ่มให้ AI ช่วยเขียนได้)"
                      value={promoDescription}
                      onChange={(e) => setPromoDescription(e.target.value)}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer"
                  >
                    <Megaphone className="w-4 h-4" />
                    <span>บรอดแคสต์ส่งพุชแจ้งเตือนนักศึกษาทันที</span>
                  </button>
                </form>
              </div>
            )}

            {/* Bottom Laptop Status Strip */}
            <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span>Terminal: KINRAI-POS-01</span>
              <span>สถานะ: ออนไลน์ (พร้อมรับออเดอร์)</span>
            </div>

          </div>

        </div>

      </div>

    </div>
  );
}

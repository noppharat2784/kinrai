import React from 'react';
import { ThumbsUp, ShoppingBag, Sparkles, Check, Flame, Star } from 'lucide-react';
import { VoteOption } from '../types';
import { useTranslation, Language } from '../utils/lang';

interface TomorrowSpecialsVoteProps {
  votingOptions: VoteOption[];
  onVote: (optionId: string) => void;
  onPreOrder: (option: VoteOption) => void;
  language: Language;
  currentUser: any;
}

export default function TomorrowSpecialsVote({
  votingOptions,
  onVote,
  onPreOrder,
  language,
  currentUser
}: TomorrowSpecialsVoteProps) {
  const { translateData } = useTranslation(language);

  // Calculate total votes for percentage rendering
  const totalVotes = votingOptions.reduce((sum, opt) => sum + opt.votes, 0) || 1;

  // Sort voting options by votes descending (highest first)
  const sortedVotingOptions = [...votingOptions].sort((a, b) => b.votes - a.votes);

  return (
    <div id="tomorrow-specials-voting" className="space-y-4">
      <div className="bg-amber-50/70 border border-orange-200/70 rounded-2xl p-4 flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center text-lg shrink-0">
          🗳️
        </div>
        <div className="space-y-1">
          <h4 className="font-black text-sm text-slate-800 leading-snug">
            {language === 'th' ? 'โหวตความสนใจเมนูวันพรุ่งนี้ (Interest Signal)' : 'Co-create Tomorrow\'s Specials!'}
          </h4>
          <p className="text-[11px] text-slate-600 leading-relaxed font-semibold">
            {language === 'th'
              ? 'การโหวตเป็นสัญญาณความสนใจเพื่อช่วยร้านวางแผนวัตถุดิบ (ไม่ถือเป็นการจองยืนยัน และไม่ถูกนับรวมในยอดขายจริงหรือยอดจองล่วงหน้าที่ตัดรอบ 09:00 น.)'
              : 'Votes act as a demand interest signal to help kitchens prepare ingredients (separate from confirmed pickup reservations and realized sales).'}
          </p>
        </div>
      </div>

      {/* Spacious list of voting options - Stacked vertically (just like Store menu list) */}
      <div className="flex flex-col gap-3">
        {sortedVotingOptions.map((option, index) => {
          const votePercentage = Math.round((option.votes / totalVotes) * 100);
          const hasVoted = Boolean(
            currentUser &&
            (option.votedUsers.includes(currentUser.id) ||
              option.votedUsers.includes(currentUser.email))
          );
          const isWinner = index === 0 && option.votes > 0;

          return (
            <div
              key={option.id}
              className={`bg-white rounded-2xl shadow-sm hover:shadow-md transition-all duration-300 border p-3.5 flex gap-4 select-none relative overflow-hidden ${
                hasVoted 
                  ? 'border-orange-400 bg-orange-50/[0.01] ring-2 ring-orange-500/10' 
                  : isWinner 
                    ? 'border-amber-400 bg-amber-500/[0.01]' 
                    : 'border-slate-100/80'
              }`}
            >
              {/* Left Side: Content & Action Footer */}
              <div className="flex-1 flex flex-col justify-between min-w-0">
                <div className="space-y-2">
                  {/* Row 1: Stall Badge, Rank Badge, & Top Status */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Rank Indicator */}
                    <span className={`text-[9px] font-black px-2 py-0.5 rounded-md tracking-wider uppercase flex items-center gap-0.5 ${
                      isWinner 
                        ? 'bg-amber-100 text-amber-800 border border-amber-200' 
                        : 'bg-slate-100 text-slate-600'
                    }`}>
                      {isWinner ? (
                        <>
                          <Flame className="w-3 h-3 text-amber-600 fill-amber-500" />
                          <span>{language === 'th' ? 'ยอดนิยมอันดับ 1' : 'NO.1 LEADER'}</span>
                        </>
                      ) : (
                        <span>#{index + 1}</span>
                      )}
                    </span>

                    {/* Stall Name badge */}
                    <span className="bg-slate-50 text-slate-500 border border-slate-100 text-[9px] font-bold px-2 py-0.5 rounded-md truncate max-w-[150px]">
                      🏪 {translateData(option.stallName)}
                    </span>

                    {option.isAiSuggested && (
                      <span className="bg-slate-900 text-amber-400 text-[9px] font-black px-2 py-0.5 rounded-md flex items-center gap-1">
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>{language === 'th' ? 'AI แนะนำพิเศษ' : 'AI Special'}</span>
                      </span>
                    )}
                  </div>

                  {/* Row 2: Food Title (Beautiful, unconstrained) */}
                  <div>
                    <h3 className="font-extrabold text-slate-850 text-sm sm:text-base leading-snug hover:text-orange-500 transition-colors">
                      {translateData(option.name)}
                    </h3>
                    {option.reason && (
                      <p className="text-[10px] text-slate-500 font-medium mt-0.5 line-clamp-2">
                        💡 {option.reason}
                      </p>
                    )}
                  </div>

                  {/* Row 3: Progress & Voting Tracker Panel */}
                  <div className="space-y-1.5 bg-slate-50/50 p-2.5 rounded-xl border border-slate-100/40">
                    <div className="flex items-center justify-between text-[11px] font-extrabold">
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <ThumbsUp className={`w-3.5 h-3.5 ${hasVoted ? 'text-orange-500 fill-orange-500' : 'text-slate-400'}`} />
                        <span>
                          {option.votes} {language === 'th' ? 'คนโหวตหนุน' : 'votes'}
                        </span>
                      </div>
                      <span className="text-orange-600 font-black">{votePercentage}%</span>
                    </div>

                    {/* Compact sleek progress bar */}
                    <div className="w-full h-1.5 bg-slate-200/60 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-orange-500 to-amber-500 transition-all duration-500 rounded-full"
                        style={{ width: `${votePercentage}%` }}
                      />
                    </div>

                    {/* Dynamic queue tracking label */}
                    {option.preOrdersCount > 0 ? (
                      <div className="text-[10px] text-emerald-700 font-extrabold flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                        <span>
                          {language === 'th' 
                            ? `สั่งจองล่วงหน้าแล้ว ${option.preOrdersCount} คิวสำเร็จ` 
                            : `Pre-ordered: ${option.preOrdersCount} pax`}
                        </span>
                      </div>
                    ) : (
                      <p className="text-[9px] text-slate-400 font-bold pl-0.5">
                        {language === 'th' ? 'ยังไม่มีคิวสั่งจอง สามารถประเดิมเป็นคิวแรกได้ทันที' : 'No pre-orders yet. Be the first!'}
                      </p>
                    )}
                  </div>
                </div>

                {/* Footer: Price Indicator & Easy Touch Action Buttons */}
                <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  {/* Pricing block */}
                  <div className="leading-none shrink-0">
                    <span className="text-[8px] text-slate-400 block uppercase font-bold tracking-wider">
                      {language === 'th' ? 'ราคาพิเศษพรุ่งนี้' : 'PROMO PRICE'}
                    </span>
                    <span className="text-base font-black text-orange-500">
                      ฿{option.price}
                    </span>
                  </div>

                  {/* Actions (Vote / Pre-order buttons) */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      id={`btn-vote-option-${option.id}`}
                      onClick={() => onVote(option.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black tracking-tight transition-all active:scale-95 flex items-center gap-1 cursor-pointer border shadow-xs ${
                        hasVoted
                          ? 'bg-orange-500 text-white border-orange-500 shadow-sm shadow-orange-100'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>{hasVoted ? (language === 'th' ? 'โหวตแล้ว' : 'Voted') : (language === 'th' ? 'โหวต' : 'Vote')}</span>
                    </button>

                    <button
                      id={`btn-preorder-option-${option.id}`}
                      onClick={() => onPreOrder(option)}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 rounded-xl text-[11px] font-black tracking-tight transition-all active:scale-95 flex items-center gap-1 cursor-pointer border border-slate-950 shadow-md shadow-slate-100"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
                      <span>{language === 'th' ? 'สั่งล่วงหน้า' : 'Pre-order'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Side: Food Image Thumbnail */}
              <div className="w-24 h-24 sm:w-28 sm:h-28 overflow-hidden rounded-2xl bg-slate-50 relative shrink-0 shadow-inner border border-slate-100 flex items-center justify-center self-center">
                <img
                  src={option.image}
                  alt={translateData(option.name)}
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

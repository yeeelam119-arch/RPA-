/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { Star, StarHalf, CheckCircle2, User, Trophy, ArrowLeft, Search, Trash2, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from './lib/supabase';

// --- Types ---
interface ScoringMetric {
  id: string;
  title: string;
  weight: number;
  description: string;
}

interface Submission {
  id: string;
  candidateName: string;
  avatarUrl: string;
  scores: Record<string, number>;
  finalScore: number;
  timestamp: number;
}

const METRICS: ScoringMetric[] = [
  {
    id: 'practicality',
    title: '实用性',
    weight: 0.5,
    description: '内容贴合实际业务场景，解决痛点到位，实用性强。',
  },
  {
    id: 'efficiency',
    title: '业务提效',
    weight: 0.2,
    description: '极大提高效率或带来经济价值，泛用性极高。',
  },
  {
    id: 'innovation',
    title: '创新性',
    weight: 0.2,
    description: '实现形式新颖，采用创新性技术/手段实现 RPA 流程。',
  },
  {
    id: 'presentation',
    title: '现场表现',
    weight: 0.1,
    description: '表达逻辑清晰，对作品内容掌握熟练。',
  },
];

// --- Components ---

interface StarRatingProps {
  value: number;
  onChange: (value: number) => void;
}

const StarRating: React.FC<StarRatingProps> = ({ value, onChange }) => {
  const [hoverValue, setHoverValue] = useState<number | null>(null);

  const displayValue = hoverValue !== null ? hoverValue : value;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>, index: number) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const isHalf = x < rect.width / 2;
    setHoverValue(index + (isHalf ? 0.5 : 1));
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>, index: number) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const isHalf = x < rect.width / 2;
    onChange(index + (isHalf ? 0.5 : 1));
  };

  return (
    <div className="flex items-center gap-1">
      <div className="flex" onMouseLeave={() => setHoverValue(null)}>
        {[...Array(10)].map((_, i) => {
          const starValue = i + 1;
          const isFull = displayValue >= starValue;
          const isHalf = !isFull && displayValue >= starValue - 0.5;

          return (
            <div
              key={i}
              className="cursor-pointer p-0.5 transition-transform hover:scale-110"
              onMouseMove={(e) => handleMouseMove(e, i)}
              onClick={(e) => handleClick(e, i)}
            >
              {isFull ? (
                <Star className="w-6 h-6 fill-yellow-400 text-yellow-400" />
              ) : isHalf ? (
                <StarHalf className="w-6 h-6 fill-yellow-400 text-yellow-400" />
              ) : (
                <Star className="w-6 h-6 text-gray-300" />
              )}
            </div>
          );
        })}
      </div>
      <span className="ml-3 text-sm font-medium text-gray-600 min-w-[3rem]">
        {displayValue.toFixed(1)} 星
      </span>
    </div>
  );
};

export default function App() {
  const [view, setView] = useState<'scoring' | 'rankings'>('scoring');
  const [candidateName, setCandidateName] = useState('');
  const [scores, setScores] = useState<Record<string, number>>({
    practicality: 0,
    efficiency: 0,
    innovation: 0,
    presentation: 0,
  });
  const [showSuccess, setShowSuccess] = useState(false);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isThinking, setIsThinking] = useState(false);
  const [dbStatus, setDbStatus] = useState<'online' | 'offline' | 'error'>('offline');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // Load submissions from Supabase
  useEffect(() => {
    const fetchSubmissions = async () => {
      setIsLoading(true);
      try {
        const isConfigured = import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY;
        
        if (!isConfigured) {
          setDbStatus('offline');
          const saved = localStorage.getItem('rpa_submissions');
          if (saved) setSubmissions(JSON.parse(saved));
          return;
        }

        const { data, error } = await supabase
          .from('submissions')
          .select('*')
          .order('timestamp', { ascending: false });

        if (error) {
          // If table doesn't exist, Supabase returns a specific error
          if (error.code === '42P01') {
            throw new Error('数据库表 submissions 不存在，请先创建。');
          }
          throw error;
        }
        
        if (data) {
          setSubmissions(data);
          setDbStatus('online');
        }
      } catch (e: any) {
        console.error('Database connection issue:', e);
        setDbStatus('error');
        setErrorMessage(e.message || '无法连接到云端数据库');
        // Fallback to localStorage
        const saved = localStorage.getItem('rpa_submissions');
        if (saved) setSubmissions(JSON.parse(saved));
      } finally {
        setIsLoading(false);
      }
    };

    fetchSubmissions();
  }, []);

  const finalScore = useMemo(() => {
    return METRICS.reduce((acc, metric) => {
      return acc + (scores[metric.id] || 0) * metric.weight;
    }, 0);
  }, [scores]);

  const rankedSubmissions = useMemo(() => {
    return [...submissions]
      .filter(s => s.candidateName.toLowerCase().includes(searchQuery.toLowerCase()))
      .sort((a, b) => b.finalScore - a.finalScore);
  }, [submissions, searchQuery]);

  const handleScoreChange = (id: string, value: number) => {
    setIsThinking(true);
    setScores((prev) => ({ ...prev, [id]: value }));
    setTimeout(() => setIsThinking(false), 800);
  };

  const handleSubmit = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    
    if (!candidateName.trim()) {
      setErrorMessage('请先输入选手姓名哦');
      setTimeout(() => setErrorMessage(null), 3000);
      return;
    }
    
    const newSubmission: Submission = {
      id: Date.now().toString(),
      candidateName,
      avatarUrl: "https://api.dicebear.com/9.x/bottts/svg?seed=Aneka&backgroundColor=c0aede",
      scores: { ...scores },
      finalScore,
      timestamp: Date.now(),
    };

    setIsLoading(true);
    let supabaseSuccess = false;
    let specificError = '';

    // 1. Try Supabase first
    try {
      const isConfigured = import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY;
      
      if (isConfigured) {
        // Create a payload that matches the database schema
        const dbPayload = {
          id: newSubmission.id,
          candidateName: newSubmission.candidateName,
          avatarUrl: newSubmission.avatarUrl,
          scores: newSubmission.scores,
          finalScore: newSubmission.finalScore,
          timestamp: newSubmission.timestamp,
        };

        const { error } = await supabase
          .from('submissions')
          .insert([dbPayload]);

        if (error) {
          console.error('Supabase Insert Error:', error);
          specificError = error.message;
          throw error;
        }
        supabaseSuccess = true;
        setDbStatus('online');
      } else {
        setDbStatus('offline');
      }
    } catch (e: any) {
      console.error('Supabase submission failed:', e);
      setDbStatus('error');
      specificError = e.message || '网络连接异常';
    }

    // 2. Always update local state and localStorage as backup
    const updatedSubmissions = [newSubmission, ...submissions];
    setSubmissions(updatedSubmissions);
    localStorage.setItem('rpa_submissions', JSON.stringify(updatedSubmissions));

    setIsLoading(false);
    setShowSuccess(true);
    
    if (!supabaseSuccess) {
      if (dbStatus === 'offline') {
        setErrorMessage('未配置云端数据库，已保存至本地');
      } else {
        setErrorMessage(`同步失败: ${specificError}。已自动保存至本地`);
      }
      setTimeout(() => setErrorMessage(null), 6000);
    }

    setTimeout(() => {
      setShowSuccess(false);
      setCandidateName('');
      setScores({
        practicality: 0,
        efficiency: 0,
        innovation: 0,
        presentation: 0,
      });
    }, 2500);
  };

  const clearAllSubmissions = async () => {
    setIsLoading(true);
    try {
      if (dbStatus === 'online') {
        const { error } = await supabase
          .from('submissions')
          .delete()
          .neq('id', '0'); // Delete all

        if (error) throw error;
      }
      
      setSubmissions([]);
      localStorage.removeItem('rpa_submissions');
      setShowClearConfirm(false);
    } catch (e: any) {
      console.error('Failed to clear submissions', e);
      setErrorMessage(`清空失败: ${e.message}`);
      setTimeout(() => setErrorMessage(null), 3000);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7F9] text-[#1D2129] font-sans selection:bg-blue-100">
      {/* Global Error Notification */}
      <AnimatePresence>
        {errorMessage && (
          <motion.div
            initial={{ y: -100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -100, opacity: 0 }}
            className="fixed top-24 left-1/2 -translate-x-1/2 z-[100] w-full max-w-md px-4"
          >
            <div className="bg-red-500 text-white px-6 py-3 rounded-2xl shadow-2xl flex items-center justify-between gap-4 border-2 border-white/20">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center">
                  <Trash2 className="w-4 h-4 text-white" />
                </div>
                <p className="text-sm font-bold">{errorMessage}</p>
              </div>
              <button 
                onClick={() => setErrorMessage(null)}
                className="p-1 hover:bg-white/20 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-4 h-4 rotate-90" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-4 sticky top-0 z-10 shadow-sm">
        <div className="max-w-4xl mx-auto flex justify-between items-center">
          <div 
            className="flex items-center gap-3 cursor-pointer group relative"
            onClick={() => setView('scoring')}
          >
            {/* Peeking Mascot in Header */}
            <motion.img 
              src="https://api.dicebear.com/9.x/bottts/svg?seed=Aneka&backgroundColor=c0aede"
              alt="Mascot"
              initial={{ scale: 0, rotate: -20 }}
              animate={{ scale: 1, rotate: 0 }}
              whileHover={{ scale: 1.1, rotate: 5 }}
              className="w-10 h-10 md:w-12 md:h-12 object-contain"
              referrerPolicy="no-referrer"
            />
            <div className="relative hidden sm:block">
              <div className="w-1 h-8 bg-blue-100 rounded-full" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#0052D9]">RPA大赛评分系统</h1>
              <p className="text-[10px] text-gray-400 font-medium tracking-widest uppercase">Intelligent Scoring Engine</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setView(view === 'scoring' ? 'rankings' : 'scoring')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                view === 'rankings' 
                ? 'bg-[#0052D9] text-white shadow-md' 
                : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {view === 'scoring' ? (
                <>
                  <Trophy className="w-4 h-4" /> 查看排名
                </>
              ) : (
                <>
                  <ArrowLeft className="w-4 h-4" /> 返回评分
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8 pb-32 relative">
        {/* Floating Mascot - Contextual Robot */}
        {view === 'scoring' && (
          <motion.div 
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            className="fixed right-8 bottom-32 hidden xl:flex flex-col items-center gap-2"
          >
            <motion.div 
              key={errorMessage ? 'error' : (isLoading ? 'loading' : (isThinking ? 'thinking' : (finalScore > 9.5 ? 'god' : finalScore > 8.5 ? 'amazing' : finalScore > 6 ? 'good' : finalScore > 3 ? 'mid' : finalScore > 0 ? 'low' : 'none')))}
              initial={{ scale: 0.8, opacity: 0, y: 10 }}
              animate={{ 
                scale: 1, 
                opacity: 1, 
                y: 0,
                transition: { type: "spring", stiffness: 300, damping: 20 }
              }}
              className={`p-4 rounded-2xl shadow-xl border relative max-w-[220px] ${errorMessage ? 'bg-red-50 border-red-100' : 'bg-white border-blue-50'}`}
            >
              <p className={`text-xs font-bold leading-relaxed ${errorMessage ? 'text-red-600' : 'text-blue-600'}`}>
                {errorMessage || (isLoading ? "正在与云端同步数据..." : (isThinking ? "让我仔细算算..." : 
                 !candidateName ? "请先输入选手的名字哦～" : 
                 finalScore === 0 ? "准备好开始评分了吗？" : 
                 finalScore > 9.5 ? "神级作品！简直是 RPA 界的艺术品！" : 
                 finalScore > 8.5 ? "哇！这个方案非常有竞争力！" : 
                 finalScore > 6 ? "很稳健的表现，不错！" : 
                 finalScore > 3 ? "表现平平，继续加油！" : 
                 "看来还有很大的进步空间呢..."))}
              </p>
              <div className={`absolute -bottom-2 right-6 w-4 h-4 border-r border-b rotate-45 ${errorMessage ? 'bg-red-50 border-red-100' : 'bg-white border-blue-50'}`} />
            </motion.div>
            <motion.img 
              animate={{ 
                y: (isThinking || errorMessage || isLoading) ? [0, -5, 0] : [0, -10, 0],
                rotate: errorMessage ? [0, -10, 10, -10, 10, 0] : (isLoading ? [0, 360] : (isThinking ? [0, 10, -10, 0] : (finalScore > 8.5 ? [0, -5, 5, 0] : 0))),
                scale: (isThinking || errorMessage || isLoading) ? 1.1 : 1
              }}
              transition={{ 
                y: { repeat: Infinity, duration: (isThinking || errorMessage || isLoading) ? 0.4 : 3, ease: "easeInOut" },
                rotate: { repeat: (errorMessage || isLoading) ? (isLoading ? Infinity : 0) : Infinity, duration: errorMessage ? 0.5 : (isLoading ? 2 : (isThinking ? 0.2 : 0.5)) },
                scale: { duration: 0.2 }
              }}
              src="https://api.dicebear.com/9.x/bottts/svg?seed=Aneka&backgroundColor=c0aede"
              alt="Mascot"
              className="w-24 h-24 drop-shadow-2xl rounded-2xl object-contain bg-white/50 p-2"
              referrerPolicy="no-referrer"
            />
          </motion.div>
        )}

        <AnimatePresence mode="wait">
          {view === 'scoring' ? (
            <motion.div
              key="scoring"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
            >
              {/* Candidate Info */}
              <section className="mb-8 flex flex-col sm:flex-row sm:items-end gap-6">
                <div className="flex-1">
                  <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                    <User className="w-4 h-4 text-blue-500" /> 选手姓名
                  </label>
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <input
                        type="text"
                        value={candidateName}
                        onChange={(e) => setCandidateName(e.target.value)}
                        placeholder="请输入或选择选手姓名"
                        className="w-full sm:w-80 px-4 py-3 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#0052D9] focus:border-transparent outline-none transition-all shadow-sm text-lg font-bold"
                      />
                    </div>
                    {candidateName && (
                      <motion.img 
                        initial={{ scale: 0, rotate: -20 }}
                        animate={{ scale: 1, rotate: 0 }}
                        src="https://api.dicebear.com/9.x/bottts/svg?seed=Aneka&backgroundColor=c0aede"
                        alt="Preview"
                        className="w-12 h-12 rounded-xl border border-blue-100 shadow-sm bg-white"
                        referrerPolicy="no-referrer"
                      />
                    )}
                  </div>
                </div>
                <div className="hidden sm:block pb-2">
                  <p className="text-xs text-gray-400 italic">“ 每一份努力都值得被精准记录 ”</p>
                </div>
              </section>

              {/* Scoring Cards */}
              <div className="grid gap-6">
                {METRICS.map((metric, index) => (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                    key={metric.id}
                    className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 hover:shadow-lg hover:border-blue-100 transition-all group"
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-lg bg-blue-50 text-[#0052D9] flex items-center justify-center font-black text-sm group-hover:bg-[#0052D9] group-hover:text-white transition-colors">
                          {index + 1}
                        </span>
                        <h3 className="text-xl font-bold text-gray-800">
                          {metric.title}
                        </h3>
                      </div>
                      <span className="text-xs font-bold px-3 py-1 bg-gray-50 text-gray-500 rounded-full border border-gray-100">
                        权重: {metric.weight * 100}%
                      </span>
                    </div>
                    <p className="text-sm text-gray-400 mb-8 leading-relaxed pl-11">
                      {metric.description}
                    </p>
                    
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pl-11">
                      <StarRating
                        value={scores[metric.id]}
                        onChange={(val) => handleScoreChange(metric.id, val)}
                      />
                      <div className="bg-gray-50 px-4 py-2 rounded-xl border border-gray-100 text-right min-w-[100px]">
                        <span className="text-[10px] text-gray-400 font-bold uppercase block">Weighted</span>
                        <span className="text-lg font-mono font-black text-[#0052D9]">
                          {((scores[metric.id] || 0) * metric.weight).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="rankings"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center">
                    <Trophy className="w-6 h-6 text-[#0052D9]" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-gray-800">评分排名看板</h2>
                    <p className="text-sm text-gray-500 font-medium">共计 {submissions.length} 位选手的精彩表现</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      placeholder="搜索选手姓名..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0052D9] outline-none shadow-sm"
                    />
                  </div>
                  <button
                    onClick={() => setShowClearConfirm(true)}
                    className="p-3 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all border border-transparent hover:border-red-100"
                    title="清空所有记录"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              </div>


              {isLoading ? (
                <div className="bg-white rounded-2xl p-20 text-center border border-gray-100 flex flex-col items-center">
                  <Loader2 className="w-10 h-10 text-[#0052D9] animate-spin mb-4" />
                  <p className="text-gray-500 font-medium">正在加载评分数据...</p>
                </div>
              ) : rankedSubmissions.length > 0 ? (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-gray-50/50 border-b border-gray-100">
                        <th className="px-8 py-5 text-xs font-black text-gray-400 uppercase tracking-widest">Rank</th>
                        <th className="px-8 py-5 text-xs font-black text-gray-400 uppercase tracking-widest">Candidate</th>
                        <th className="px-8 py-5 text-xs font-black text-gray-400 uppercase tracking-widest hidden sm:table-cell">Time</th>
                        <th className="px-8 py-5 text-xs font-black text-gray-400 uppercase tracking-widest text-right">Final Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {rankedSubmissions.map((sub, idx) => (
                        <tr key={sub.id} className="hover:bg-blue-50/20 transition-colors group">
                          <td className="px-8 py-6">
                            <div className={`
                              w-10 h-10 rounded-xl flex items-center justify-center font-black text-base transition-transform group-hover:scale-110
                              ${idx === 0 ? 'bg-yellow-100 text-yellow-700 shadow-sm shadow-yellow-100' : 
                                idx === 1 ? 'bg-slate-100 text-slate-700' : 
                                idx === 2 ? 'bg-orange-100 text-orange-700' : 'text-gray-300'}
                            `}>
                              {idx + 1}
                            </div>
                          </td>
                          <td className="px-8 py-6">
                            <div className="flex items-center gap-4">
                              <img 
                                src={sub.avatarUrl || "https://api.dicebear.com/9.x/bottts/svg?seed=Aneka&backgroundColor=c0aede"}
                                alt={sub.candidateName}
                                className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100"
                                referrerPolicy="no-referrer"
                              />
                              <div className="flex flex-col">
                                <span className="font-bold text-gray-800 text-lg">{sub.candidateName}</span>
                                <span className="text-[10px] text-gray-400 font-bold uppercase tracking-tighter">Verified Submission</span>
                              </div>
                            </div>
                          </td>
                          <td className="px-8 py-6 hidden sm:table-cell">
                            <span className="text-xs text-gray-400 font-medium">
                              {new Date(sub.timestamp).toLocaleString('zh-CN', {
                                month: '2-digit',
                                day: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                          </td>
                          <td className="px-8 py-6 text-right">
                            <span className="text-2xl font-black text-[#0052D9] tabular-nums">
                              {sub.finalScore.toFixed(2)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="bg-white rounded-2xl p-16 text-center border-2 border-dashed border-gray-100">
                  <motion.div 
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="relative inline-block mb-6"
                  >
                    <div className="w-32 h-32 bg-gray-50 rounded-full flex items-center justify-center mx-auto overflow-hidden">
                      <img 
                        src="https://api.dicebear.com/9.x/bottts/svg?seed=Milo&backgroundColor=d1d4f9"
                        alt="Searching Mascot"
                        className="w-24 h-24 grayscale opacity-50"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <motion.div 
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 4, ease: "linear" }}
                      className="absolute inset-0 border-2 border-dashed border-blue-200 rounded-full"
                    />
                  </motion.div>
                  <h3 className="text-xl font-bold text-gray-800 mb-2">暂无评分记录</h3>
                  <p className="text-gray-400 max-w-xs mx-auto">目前还没有任何选手的评分数据，点击右上角返回评分页面开始吧！</p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer Status Bar (Only in scoring view) */}
      {view === 'scoring' && (
        <footer className="fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-md border-t border-gray-100 px-6 py-5 shadow-[0_-8px_30px_rgba(0,0,0,0.04)] z-20">
          <div className="max-w-4xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-6">
            <div className="flex items-center gap-6">
              <div className="flex flex-col">
                <span className="text-[10px] text-gray-400 font-black uppercase tracking-widest">Candidate</span>
                <span className="font-bold text-gray-800 text-lg">{candidateName || '---'}</span>
              </div>
              <div className="w-px h-8 bg-gray-100" />
              <div className="flex flex-col">
                <span className="text-[10px] text-gray-400 font-black uppercase tracking-widest">Total Score</span>
                <span className="text-4xl font-black text-[#0052D9] tabular-nums leading-none">
                  {finalScore.toFixed(2)}
                </span>
              </div>
              <div className="w-px h-8 bg-gray-100" />
              <div className="flex flex-col">
                <span className="text-[10px] text-gray-400 font-black uppercase tracking-widest">DB Status</span>
                <div className="flex items-center gap-1.5 mt-1">
                  <div className={`w-2 h-2 rounded-full animate-pulse ${
                    dbStatus === 'online' ? 'bg-green-500' : dbStatus === 'error' ? 'bg-red-500' : 'bg-gray-400'
                  }`} />
                  <span className="text-xs font-bold text-gray-600 uppercase">
                    {dbStatus === 'online' ? 'Cloud' : dbStatus === 'error' ? 'Sync Error' : 'Local Only'}
                  </span>
                </div>
              </div>
            </div>
            
            <button
              onClick={handleSubmit}
              disabled={showSuccess || isLoading}
              className={`
                px-12 py-4 rounded-2xl font-black text-white transition-all transform active:scale-95 text-lg shadow-xl
                ${showSuccess 
                  ? 'bg-green-500 cursor-default shadow-green-100' 
                  : (isLoading ? 'bg-blue-400 cursor-wait' : 'bg-[#0052D9] hover:bg-[#003EB3] hover:shadow-blue-200 shadow-blue-100')}
              `}
            >
              {showSuccess ? (
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-6 h-6" /> 提交成功
                </span>
              ) : isLoading ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin" /> 正在提交...
                </span>
              ) : (
                '确认提交评分'
              )}
            </button>
          </div>
        </footer>
      )}

      {/* Success Overlay with Gift Mascot */}
      <AnimatePresence>
        {showSuccess && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0052D9]/10 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white p-12 rounded-[2.5rem] shadow-2xl border border-blue-50 flex flex-col items-center text-center max-w-sm mx-6 relative"
            >
              {/* Confetti effect placeholder */}
              <div className="absolute inset-0 pointer-events-none">
                {[...Array(20)].map((_, i) => (
                  <motion.div
                    key={i}
                    initial={{ 
                      y: -20, 
                      opacity: 0, 
                      x: Math.random() * 400 - 200,
                      rotate: 0,
                      scale: Math.random() * 0.5 + 0.5
                    }}
                    animate={{ 
                      y: 600, 
                      opacity: [0, 1, 1, 0], 
                      x: (Math.random() * 400 - 200) + (Math.sin(i) * 50),
                      rotate: 360,
                      scale: [1, 0.8, 1]
                    }}
                    transition={{ 
                      duration: Math.random() * 2 + 2, 
                      repeat: Infinity, 
                      delay: i * 0.1,
                      ease: "linear"
                    }}
                    className={`w-3 h-3 absolute top-0 left-1/2 rounded-sm ${
                      ['bg-blue-400', 'bg-yellow-400', 'bg-pink-400', 'bg-green-400', 'bg-purple-400'][i % 5]
                    }`}
                  />
                ))}
              </div>

              <div className="relative mb-8">
                <div className="w-32 h-32 bg-blue-50 rounded-full flex items-center justify-center">
                  {/* Celebratory Mascot */}
                  <motion.img 
                    animate={{ 
                      y: [0, -20, 0],
                      rotate: [0, -5, 5, 0],
                      scale: [1, 1.1, 1]
                    }}
                    transition={{ 
                      y: { repeat: Infinity, duration: 2, ease: "easeInOut" },
                      rotate: { repeat: Infinity, duration: 3, ease: "easeInOut" },
                      scale: { repeat: Infinity, duration: 2, ease: "easeInOut" }
                    }}
                    src="https://api.dicebear.com/9.x/bottts/svg?seed=Aneka&backgroundColor=c0aede"
                    alt="Celebratory Mascot"
                    className="w-24 h-24 object-contain bg-white rounded-full p-2"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <motion.div 
                  initial={{ scale: 0 }}
                  animate={{ scale: [0, 1.5, 1] }}
                  transition={{ delay: 0.3, duration: 0.5 }}
                  className="absolute -top-2 -right-2 w-10 h-10 bg-green-500 rounded-full flex items-center justify-center border-4 border-white shadow-lg"
                >
                  <CheckCircle2 className="w-5 h-5 text-white" />
                </motion.div>
              </div>
              <h2 className="text-3xl font-black text-gray-800 mb-3">评分已存档</h2>
              <p className="text-gray-500 font-medium leading-relaxed">
                太棒了！评分已成功提交。<br/>机器人助手已为您同步至排行榜。
              </p>
              <div className="mt-8 w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 2 }}
                  className="h-full bg-[#0052D9]"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Custom Confirmation Modal */}
      <AnimatePresence>
        {showClearConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/20 backdrop-blur-sm p-6"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white p-8 rounded-3xl shadow-2xl max-w-sm w-full border border-gray-100"
            >
              <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mb-6 mx-auto">
                <Trash2 className="w-8 h-8 text-red-500" />
              </div>
              <h3 className="text-xl font-bold text-gray-800 text-center mb-2">清空所有记录？</h3>
              <p className="text-gray-500 text-center text-sm mb-8 leading-relaxed">
                此操作将永久删除云端和本地的所有评分数据，且无法撤销。
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowClearConfirm(false)}
                  className="flex-1 py-3 px-4 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl font-bold transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={clearAllSubmissions}
                  className="flex-1 py-3 px-4 bg-red-500 hover:bg-red-600 text-white rounded-xl font-bold transition-colors shadow-lg shadow-red-100"
                >
                  确认删除
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

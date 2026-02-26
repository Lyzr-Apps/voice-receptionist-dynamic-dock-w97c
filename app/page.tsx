'use client'

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { callAIAgent, extractText } from '@/lib/aiAgent'
import { useRAGKnowledgeBase, crawlWebsite, validateFile } from '@/lib/ragKnowledgeBase'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { FiHome, FiPhone, FiCalendar, FiBook, FiMessageSquare, FiSearch, FiPlus, FiTrash2, FiX, FiSend, FiMic, FiMicOff, FiPhoneCall, FiPhoneOff, FiClock, FiUser, FiUpload, FiGlobe, FiChevronLeft, FiChevronRight, FiCheck, FiAlertCircle, FiTrendingUp, FiActivity } from 'react-icons/fi'

// ─── Constants ────────────────────────────────────────────────────────────────
const VOICE_AGENT_ID = '699fce8d3d3c6a57cbda065b'
const DASHBOARD_ASSISTANT_ID = '699fce9f59ac0da4094a9f04'
const RAG_ID = '699fce68f572c99c0ffb757c'

// ─── Types ────────────────────────────────────────────────────────────────────
type ActiveTab = 'dashboard' | 'calls' | 'appointments' | 'knowledge'
type VoiceStatus = 'idle' | 'connecting' | 'connected' | 'speaking' | 'listening' | 'disconnected'

interface CallEntry {
  id: string
  date: string
  time: string
  caller: string
  callerPhone: string
  duration: string
  status: 'answered' | 'missed' | 'appointment_booked'
  summary: string
  transcript: string[]
}

interface Appointment {
  id: string
  date: string
  time: string
  customerName: string
  customerPhone: string
  status: 'confirmed' | 'pending' | 'cancelled'
  sourceCallId: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  insights?: Array<{ title: string; detail: string; metric: string }>
  suggestions?: string[]
  timestamp: string
}

interface FAQ {
  id: string
  question: string
  answer: string
}

// ─── Mock Data ────────────────────────────────────────────────────────────────
const MOCK_CALLS: CallEntry[] = [
  { id: 'c1', date: '2026-02-26', time: '09:15 AM', caller: 'Margaret Whitfield', callerPhone: '(555) 234-5678', duration: '4:32', status: 'appointment_booked', summary: 'Inquired about teeth cleaning. Booked appointment for March 3rd at 10:00 AM.', transcript: ['AI: Thank you for calling Heritage Dental. How may I assist you today?', 'Caller: Hi, I would like to schedule a teeth cleaning appointment.', 'AI: Of course! I have availability this week on Wednesday and Friday. Would either work for you?', 'Caller: Friday morning would be perfect.', 'AI: I have a 10:00 AM slot on Friday, March 3rd. Shall I book that for you?', 'Caller: Yes, that works great.', 'AI: Wonderful! You are booked for March 3rd at 10:00 AM. You will receive a confirmation shortly.'] },
  { id: 'c2', date: '2026-02-26', time: '09:42 AM', caller: 'Robert Ashton', callerPhone: '(555) 345-6789', duration: '2:18', status: 'answered', summary: 'Asked about office hours and insurance accepted. Provided information.', transcript: ['AI: Good morning, Heritage Dental. How can I help?', 'Caller: What are your office hours?', 'AI: We are open Monday through Friday, 8 AM to 6 PM, and Saturdays from 9 AM to 2 PM.', 'Caller: Do you accept Blue Cross insurance?', 'AI: Yes, we do accept Blue Cross Blue Shield plans. Would you like to schedule a visit?', 'Caller: Not today, but thank you for the information.', 'AI: Of course, have a wonderful day!'] },
  { id: 'c3', date: '2026-02-26', time: '10:05 AM', caller: 'Unknown Caller', callerPhone: '(555) 456-7890', duration: '0:00', status: 'missed', summary: 'Missed call. No voicemail left.', transcript: [] },
  { id: 'c4', date: '2026-02-26', time: '10:30 AM', caller: 'Diana Prescott', callerPhone: '(555) 567-8901', duration: '6:15', status: 'appointment_booked', summary: 'Requested consultation for dental implants. Booked for March 5th.', transcript: ['AI: Heritage Dental, how may I help you today?', 'Caller: I am interested in dental implants and would like a consultation.', 'AI: Absolutely! Our implant specialist Dr. Harrison has availability next week. Would Tuesday or Wednesday work?', 'Caller: Wednesday afternoon please.', 'AI: I have 2:30 PM on Wednesday, March 5th with Dr. Harrison. Does that work?', 'Caller: Perfect, please book that.', 'AI: Done! I have you confirmed for March 5th at 2:30 PM with Dr. Harrison for an implant consultation.'] },
  { id: 'c5', date: '2026-02-26', time: '11:00 AM', caller: 'Thomas Kensington', callerPhone: '(555) 678-9012', duration: '1:45', status: 'answered', summary: 'Confirmed existing appointment for tomorrow. No changes needed.', transcript: ['AI: Heritage Dental, good morning!', 'Caller: Hi, I just wanted to confirm my appointment for tomorrow.', 'AI: Of course! I see your appointment for February 27th at 11:30 AM with Dr. Mills. Is that correct?', 'Caller: Yes, that is the one. I will be there.', 'AI: Wonderful, we look forward to seeing you!'] },
  { id: 'c6', date: '2026-02-25', time: '02:15 PM', caller: 'Eleanor Beaumont', callerPhone: '(555) 789-0123', duration: '3:48', status: 'appointment_booked', summary: 'Scheduled annual checkup and X-rays for March 10th.', transcript: ['AI: Heritage Dental, how can I assist you?', 'Caller: I need to schedule my annual dental checkup.', 'AI: Happy to help! When were you last seen?', 'Caller: About a year ago, last March.', 'AI: Perfect timing! I have availability on March 10th at 9:00 AM or 3:00 PM.', 'Caller: 9 AM works for me.', 'AI: Booked! March 10th at 9:00 AM for your annual checkup and X-rays.'] },
  { id: 'c7', date: '2026-02-25', time: '03:30 PM', caller: 'James Harrington', callerPhone: '(555) 890-1234', duration: '2:05', status: 'answered', summary: 'Asked about teeth whitening pricing. Provided details and pricing.', transcript: ['AI: Heritage Dental, good afternoon!', 'Caller: How much does teeth whitening cost?', 'AI: Our in-office whitening treatment is $450, and take-home kits start at $250. Both include a consultation.', 'Caller: That sounds reasonable. I will think about it.', 'AI: Of course! Feel free to call back anytime.'] },
  { id: 'c8', date: '2026-02-25', time: '04:00 PM', caller: 'Unknown Caller', callerPhone: '(555) 901-2345', duration: '0:00', status: 'missed', summary: 'Missed call. No voicemail.', transcript: [] },
  { id: 'c9', date: '2026-02-25', time: '09:00 AM', caller: 'Catherine Sterling', callerPhone: '(555) 012-3456', duration: '5:22', status: 'appointment_booked', summary: 'Emergency toothache. Scheduled same-day appointment for 11:00 AM.', transcript: ['AI: Heritage Dental, how can I help?', 'Caller: I have a terrible toothache and need to be seen as soon as possible.', 'AI: I am sorry to hear that. Let me check for emergency availability today.', 'AI: We have an opening at 11:00 AM today with Dr. Mills. Can you come in then?', 'Caller: Yes, I will be there. Thank you so much.', 'AI: Of course. We will take good care of you.'] },
  { id: 'c10', date: '2026-02-24', time: '10:15 AM', caller: 'Philip Worthington', callerPhone: '(555) 123-4567', duration: '3:10', status: 'answered', summary: 'Inquired about pediatric dentistry services and age requirements.', transcript: ['AI: Heritage Dental, good morning!', 'Caller: Do you see children? My daughter is 4 years old.', 'AI: Absolutely! We welcome patients of all ages. Dr. Chen specializes in pediatric dentistry.', 'Caller: That is great. What should I bring for her first visit?', 'AI: Please bring her insurance card and any previous dental records if available.'] },
  { id: 'c11', date: '2026-02-24', time: '11:45 AM', caller: 'Victoria Lancaster', callerPhone: '(555) 234-5679', duration: '4:05', status: 'appointment_booked', summary: 'Booked cosmetic consultation for veneers. March 7th at 1:00 PM.', transcript: ['AI: Heritage Dental, how may I assist you?', 'Caller: I am interested in getting veneers. Can I schedule a consultation?', 'AI: Of course! Our cosmetic specialist Dr. Harrison would be happy to see you.', 'Caller: When is the soonest available?', 'AI: March 7th at 1:00 PM. Does that work?', 'Caller: That is perfect.'] },
  { id: 'c12', date: '2026-02-24', time: '01:30 PM', caller: 'Unknown Caller', callerPhone: '(555) 345-6790', duration: '0:00', status: 'missed', summary: 'Missed call during lunch hour.', transcript: [] },
  { id: 'c13', date: '2026-02-24', time: '03:00 PM', caller: 'Arthur Pemberton', callerPhone: '(555) 456-7891', duration: '2:30', status: 'answered', summary: 'Requested prescription refill for post-procedure pain medication. Transferred to nurse line.', transcript: ['AI: Heritage Dental, good afternoon!', 'Caller: I had a procedure last week and need a refill on my pain medication.', 'AI: I understand. Let me connect you with our nurse line for prescription requests.', 'Caller: Thank you.', 'AI: You are welcome. Transferring you now.'] },
  { id: 'c14', date: '2026-02-23', time: '09:30 AM', caller: 'Isabella Fontaine', callerPhone: '(555) 567-8902', duration: '3:55', status: 'appointment_booked', summary: 'Scheduled root canal follow-up for March 1st.', transcript: ['AI: Heritage Dental, how can I help you today?', 'Caller: I need to schedule a follow-up for my root canal.', 'AI: I see your records. Dr. Mills would like to see you within two weeks.', 'Caller: Can I come in on March 1st?', 'AI: We have 10:30 AM available. Shall I book that?', 'Caller: Yes please.'] },
  { id: 'c15', date: '2026-02-23', time: '11:00 AM', caller: 'William Northcott', callerPhone: '(555) 678-9013', duration: '1:50', status: 'answered', summary: 'Asked about parking availability and directions to the office.', transcript: ['AI: Heritage Dental, good morning!', 'Caller: Where is your office located? Is there parking?', 'AI: We are at 450 Heritage Boulevard, Suite 200. Free parking is available in the building garage.', 'Caller: Wonderful, thank you.'] },
]

const MOCK_APPOINTMENTS: Appointment[] = [
  { id: 'a1', date: '2026-02-27', time: '11:30 AM', customerName: 'Thomas Kensington', customerPhone: '(555) 678-9012', status: 'confirmed', sourceCallId: 'c5' },
  { id: 'a2', date: '2026-03-01', time: '10:30 AM', customerName: 'Isabella Fontaine', customerPhone: '(555) 567-8902', status: 'confirmed', sourceCallId: 'c14' },
  { id: 'a3', date: '2026-03-03', time: '10:00 AM', customerName: 'Margaret Whitfield', customerPhone: '(555) 234-5678', status: 'confirmed', sourceCallId: 'c1' },
  { id: 'a4', date: '2026-03-05', time: '02:30 PM', customerName: 'Diana Prescott', customerPhone: '(555) 567-8901', status: 'confirmed', sourceCallId: 'c4' },
  { id: 'a5', date: '2026-03-07', time: '01:00 PM', customerName: 'Victoria Lancaster', customerPhone: '(555) 234-5679', status: 'pending', sourceCallId: 'c11' },
  { id: 'a6', date: '2026-03-10', time: '09:00 AM', customerName: 'Eleanor Beaumont', customerPhone: '(555) 789-0123', status: 'confirmed', sourceCallId: 'c6' },
  { id: 'a7', date: '2026-03-12', time: '03:00 PM', customerName: 'Richard Caldwell', customerPhone: '(555) 111-2233', status: 'pending', sourceCallId: '' },
  { id: 'a8', date: '2026-03-14', time: '11:00 AM', customerName: 'Sophia Whitmore', customerPhone: '(555) 222-3344', status: 'confirmed', sourceCallId: '' },
]

// ─── Helpers ──────────────────────────────────────────────────────────────────
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) => i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part)
}

function getStatusColor(status: string) {
  switch (status) {
    case 'answered': return 'bg-green-100 text-green-800 border-green-200'
    case 'missed': return 'bg-red-100 text-red-800 border-red-200'
    case 'appointment_booked': return 'bg-amber-100 text-amber-800 border-amber-200'
    case 'confirmed': return 'bg-green-100 text-green-800 border-green-200'
    case 'pending': return 'bg-amber-100 text-amber-800 border-amber-200'
    case 'cancelled': return 'bg-red-100 text-red-800 border-red-200'
    default: return 'bg-muted text-muted-foreground'
  }
}

function getStatusLabel(status: string) {
  switch (status) {
    case 'answered': return 'Answered'
    case 'missed': return 'Missed'
    case 'appointment_booked': return 'Appt Booked'
    case 'confirmed': return 'Confirmed'
    case 'pending': return 'Pending'
    case 'cancelled': return 'Cancelled'
    default: return status
  }
}

// ─── ErrorBoundary ────────────────────────────────────────────────────────────
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Sidebar Component ────────────────────────────────────────────────────────
function Sidebar({ activeTab, setActiveTab }: { activeTab: ActiveTab; setActiveTab: (tab: ActiveTab) => void }) {
  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <FiHome className="w-5 h-5" /> },
    { id: 'calls', label: 'Call Log', icon: <FiPhone className="w-5 h-5" /> },
    { id: 'appointments', label: 'Appointments', icon: <FiCalendar className="w-5 h-5" /> },
    { id: 'knowledge', label: 'Knowledge Base', icon: <FiBook className="w-5 h-5" /> },
  ]

  return (
    <div className="w-64 min-h-screen bg-card border-r border-border/30 flex flex-col">
      <div className="p-6 border-b border-border/30">
        <h1 className="text-xl font-bold font-serif text-foreground tracking-wide">VoiceDesk AI</h1>
        <p className="text-xs text-muted-foreground mt-1 font-sans">Intelligent Receptionist</p>
      </div>
      <nav className="flex-1 py-4 px-3 space-y-1">
        {navItems.map((item) => (
          <button key={item.id} onClick={() => setActiveTab(item.id)} className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-sans transition-all duration-200", activeTab === item.id ? "bg-primary text-primary-foreground shadow-md" : "text-foreground/70 hover:bg-secondary hover:text-foreground")}>
            {item.icon}
            <span className="font-medium">{item.label}</span>
          </button>
        ))}
      </nav>
      <div className="p-4 border-t border-border/30">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse" />
          <span className="text-xs text-muted-foreground font-sans">System Online</span>
        </div>
        <div className="mt-2 space-y-1">
          <div className="flex items-center gap-2">
            <FiMic className="w-3 h-3 text-muted-foreground" />
            <span className="text-xs text-muted-foreground font-sans">Voice Receptionist</span>
          </div>
          <div className="flex items-center gap-2">
            <FiMessageSquare className="w-3 h-3 text-muted-foreground" />
            <span className="text-xs text-muted-foreground font-sans">Dashboard Assistant</span>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, trend, trendLabel }: { icon: React.ReactNode; label: string; value: string; trend?: 'up' | 'down' | 'neutral'; trendLabel?: string }) {
  return (
    <Card className="shadow-md hover:shadow-lg transition-shadow duration-300">
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div className="p-2.5 rounded-lg bg-primary/10 text-primary">{icon}</div>
          {trend && trendLabel && (
            <div className={cn("flex items-center gap-1 text-xs font-sans", trend === 'up' ? 'text-green-600' : trend === 'down' ? 'text-red-500' : 'text-muted-foreground')}>
              {trend === 'up' && <FiTrendingUp className="w-3 h-3" />}
              <span>{trendLabel}</span>
            </div>
          )}
        </div>
        <div className="mt-3">
          <p className="text-3xl font-bold font-serif text-foreground">{value}</p>
          <p className="text-xs text-muted-foreground font-sans mt-1">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Dashboard Screen ─────────────────────────────────────────────────────────
function DashboardScreen({ calls, appointments, showSample, voiceStatus, onStartCall, onEndCall, callDuration, transcript }: { calls: CallEntry[]; appointments: Appointment[]; showSample: boolean; voiceStatus: VoiceStatus; onStartCall: () => void; onEndCall: () => void; callDuration: number; transcript: string[] }) {
  const todayCalls = showSample ? calls.filter(c => c.date === '2026-02-26') : []
  const bookedToday = todayCalls.filter(c => c.status === 'appointment_booked').length
  const answeredToday = todayCalls.filter(c => c.status !== 'missed').length
  const upcomingAppts = showSample ? appointments.filter(a => a.status !== 'cancelled').slice(0, 5) : []
  const recentCalls = showSample ? calls.slice(0, 5) : []
  const formatDuration = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold font-serif text-foreground">Dashboard</h2>
        <p className="text-sm text-muted-foreground font-sans mt-1">Your receptionist performance at a glance</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={<FiPhone className="w-5 h-5" />} label="Total Calls Today" value={showSample ? String(todayCalls.length) : '0'} trend="up" trendLabel={showSample ? '+12%' : '--'} />
        <StatCard icon={<FiCalendar className="w-5 h-5" />} label="Appointments Booked" value={showSample ? String(bookedToday) : '0'} trend="up" trendLabel={showSample ? '+8%' : '--'} />
        <StatCard icon={<FiClock className="w-5 h-5" />} label="Avg Call Duration" value={showSample ? '3:24' : '0:00'} trend="neutral" trendLabel={showSample ? 'Stable' : '--'} />
        <StatCard icon={<FiCheck className="w-5 h-5" />} label="Questions Answered" value={showSample ? String(answeredToday) : '0'} trend="up" trendLabel={showSample ? '+15%' : '--'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-serif">Recent Calls</CardTitle>
            <CardDescription className="font-sans text-xs">Latest incoming calls</CardDescription>
          </CardHeader>
          <CardContent>
            {!showSample ? (
              <div className="text-center py-8">
                <FiPhone className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground font-sans">No calls yet -- your AI receptionist is ready and waiting!</p>
              </div>
            ) : (
              <ScrollArea className="h-[280px]">
                <div className="space-y-3">
                  {recentCalls.map((call) => (
                    <div key={call.id} className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 hover:bg-secondary transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
                          <FiUser className="w-4 h-4 text-primary" />
                        </div>
                        <div>
                          <p className="text-sm font-medium font-sans">{call.caller}</p>
                          <p className="text-xs text-muted-foreground font-sans">{call.time} -- {call.duration}</p>
                        </div>
                      </div>
                      <Badge variant="outline" className={cn("text-xs font-sans border", getStatusColor(call.status))}>{getStatusLabel(call.status)}</Badge>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-serif">Upcoming Appointments</CardTitle>
            <CardDescription className="font-sans text-xs">Next scheduled visits</CardDescription>
          </CardHeader>
          <CardContent>
            {!showSample ? (
              <div className="text-center py-8">
                <FiCalendar className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground font-sans">No appointments scheduled yet.</p>
              </div>
            ) : (
              <ScrollArea className="h-[280px]">
                <div className="space-y-3">
                  {upcomingAppts.map((appt) => (
                    <div key={appt.id} className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 hover:bg-secondary transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-accent/10 flex items-center justify-center">
                          <FiCalendar className="w-4 h-4 text-accent" />
                        </div>
                        <div>
                          <p className="text-sm font-medium font-sans">{appt.customerName}</p>
                          <p className="text-xs text-muted-foreground font-sans">{appt.date} at {appt.time}</p>
                        </div>
                      </div>
                      <Badge variant="outline" className={cn("text-xs font-sans border", getStatusColor(appt.status))}>{getStatusLabel(appt.status)}</Badge>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-md border-primary/20">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg font-serif flex items-center gap-2">
            <FiPhoneCall className="w-5 h-5 text-primary" />
            Voice Receptionist
          </CardTitle>
          <CardDescription className="font-sans text-xs">Test and monitor your AI receptionist</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col md:flex-row gap-6">
            <div className="flex-1 space-y-4">
              <div className="flex items-center gap-3">
                <div className={cn("w-3 h-3 rounded-full", voiceStatus === 'connected' || voiceStatus === 'speaking' || voiceStatus === 'listening' ? 'bg-green-500 animate-pulse' : voiceStatus === 'connecting' ? 'bg-amber-500 animate-pulse' : 'bg-muted-foreground/40')} />
                <span className="text-sm font-sans font-medium capitalize">{voiceStatus === 'idle' ? 'Ready to connect' : voiceStatus}</span>
                {(voiceStatus === 'connected' || voiceStatus === 'speaking' || voiceStatus === 'listening') && (
                  <span className="text-xs text-muted-foreground font-sans ml-2">{formatDuration(callDuration)}</span>
                )}
              </div>
              <div className="flex gap-3">
                {voiceStatus === 'idle' || voiceStatus === 'disconnected' ? (
                  <Button onClick={onStartCall} className="gap-2 font-sans">
                    <FiPhoneCall className="w-4 h-4" />
                    Start Test Call
                  </Button>
                ) : (
                  <Button onClick={onEndCall} variant="destructive" className="gap-2 font-sans">
                    <FiPhoneOff className="w-4 h-4" />
                    End Call
                  </Button>
                )}
              </div>
              {voiceStatus === 'connecting' && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground font-sans">
                  <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  Connecting to voice agent...
                </div>
              )}
            </div>
            <div className="flex-1">
              <p className="text-xs text-muted-foreground font-sans mb-2 font-medium uppercase tracking-wider">Live Transcript</p>
              <div className="bg-secondary/50 rounded-lg p-3 min-h-[120px] max-h-[200px] overflow-y-auto">
                {transcript.length === 0 ? (
                  <p className="text-xs text-muted-foreground font-sans italic">Transcript will appear here during a call...</p>
                ) : (
                  <div className="space-y-1.5">
                    {transcript.map((line, i) => (
                      <p key={i} className={cn("text-xs font-sans", line.startsWith('You:') ? 'text-primary font-medium' : 'text-foreground')}>{line}</p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ─── Call Log Screen ──────────────────────────────────────────────────────────
function CallLogScreen({ calls, showSample }: { calls: CallEntry[]; showSample: boolean }) {
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [selectedCall, setSelectedCall] = useState<CallEntry | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const perPage = 8

  const filtered = useMemo(() => {
    if (!showSample) return []
    return calls.filter(c => {
      const matchSearch = !searchQuery || c.caller.toLowerCase().includes(searchQuery.toLowerCase()) || c.summary.toLowerCase().includes(searchQuery.toLowerCase())
      const matchStatus = statusFilter === 'all' || c.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [calls, searchQuery, statusFilter, showSample])

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage))
  const paginated = filtered.slice((currentPage - 1) * perPage, currentPage * perPage)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold font-serif text-foreground">Call Log</h2>
        <p className="text-sm text-muted-foreground font-sans mt-1">Complete history of calls handled by your AI receptionist</p>
      </div>

      <Card className="shadow-md">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex-1 relative">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="Search by caller or summary..." className="pl-9 font-sans text-sm" value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1) }} />
            </div>
            <select className="px-3 py-2 rounded-lg border border-border bg-background text-sm font-sans text-foreground" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1) }}>
              <option value="all">All Statuses</option>
              <option value="answered">Answered</option>
              <option value="missed">Missed</option>
              <option value="appointment_booked">Appointment Booked</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {!showSample ? (
        <Card className="shadow-md">
          <CardContent className="py-16 text-center">
            <FiPhone className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
            <p className="text-lg font-serif text-foreground mb-2">No Call History</p>
            <p className="text-sm text-muted-foreground font-sans">Enable Sample Data to see example call records</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="shadow-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border/50 bg-secondary/30">
                    <th className="text-left p-3 text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider">Date / Time</th>
                    <th className="text-left p-3 text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider">Caller</th>
                    <th className="text-left p-3 text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider">Duration</th>
                    <th className="text-left p-3 text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider">Status</th>
                    <th className="text-left p-3 text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider">Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((call) => (
                    <tr key={call.id} className="border-b border-border/20 hover:bg-secondary/30 cursor-pointer transition-colors" onClick={() => setSelectedCall(call)}>
                      <td className="p-3">
                        <p className="text-sm font-sans font-medium">{call.date}</p>
                        <p className="text-xs text-muted-foreground font-sans">{call.time}</p>
                      </td>
                      <td className="p-3">
                        <p className="text-sm font-sans font-medium">{call.caller}</p>
                        <p className="text-xs text-muted-foreground font-sans">{call.callerPhone}</p>
                      </td>
                      <td className="p-3 text-sm font-sans">{call.duration}</td>
                      <td className="p-3">
                        <Badge variant="outline" className={cn("text-xs font-sans border", getStatusColor(call.status))}>{getStatusLabel(call.status)}</Badge>
                      </td>
                      <td className="p-3 max-w-[300px]">
                        <p className="text-xs text-muted-foreground font-sans truncate">{call.summary}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground font-sans">Showing {((currentPage - 1) * perPage) + 1}-{Math.min(currentPage * perPage, filtered.length)} of {filtered.length} calls</p>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage <= 1} className="font-sans">
                <FiChevronLeft className="w-4 h-4" />
              </Button>
              <span className="text-sm font-sans px-2">Page {currentPage} of {totalPages}</span>
              <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage >= totalPages} className="font-sans">
                <FiChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </>
      )}

      {selectedCall && (
        <div className="fixed inset-0 z-50 bg-black/30 flex justify-end" onClick={() => setSelectedCall(null)}>
          <div className="w-full max-w-md bg-card shadow-2xl h-full overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="p-6 border-b border-border/30 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-serif font-bold">{selectedCall.caller}</h3>
                <p className="text-xs text-muted-foreground font-sans">{selectedCall.date} at {selectedCall.time}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedCall(null)}><FiX className="w-5 h-5" /></Button>
            </div>
            <ScrollArea className="h-[calc(100vh-140px)]">
              <div className="p-6 space-y-5">
                <div className="flex items-center gap-3">
                  <Badge variant="outline" className={cn("text-xs font-sans border", getStatusColor(selectedCall.status))}>{getStatusLabel(selectedCall.status)}</Badge>
                  <span className="text-xs text-muted-foreground font-sans">Duration: {selectedCall.duration}</span>
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider mb-2">Summary</p>
                  <p className="text-sm font-sans text-foreground">{selectedCall.summary}</p>
                </div>
                <Separator />
                <div>
                  <p className="text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider mb-3">Transcript</p>
                  {selectedCall.transcript.length === 0 ? (
                    <p className="text-xs text-muted-foreground font-sans italic">No transcript available for this call.</p>
                  ) : (
                    <div className="space-y-3">
                      {selectedCall.transcript.map((line, i) => {
                        const isAI = line.startsWith('AI:')
                        return (
                          <div key={i} className={cn("p-3 rounded-lg text-xs font-sans", isAI ? 'bg-primary/10 text-foreground' : 'bg-secondary text-foreground')}>
                            <span className="font-semibold">{isAI ? 'AI Receptionist' : 'Caller'}:</span>{' '}
                            {line.replace(/^(AI:|Caller:)\s*/, '')}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            </ScrollArea>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Appointments Screen ──────────────────────────────────────────────────────
function AppointmentsScreen({ appointments, showSample }: { appointments: Appointment[]; showSample: boolean }) {
  const [view, setView] = useState<'list' | 'calendar'>('list')

  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const calendarWeeks = useMemo(() => {
    const weeks: Array<Array<{ date: string; dayNum: number; appointments: Appointment[] }>> = []
    const startDate = new Date(2026, 1, 23)
    for (let w = 0; w < 4; w++) {
      const week: Array<{ date: string; dayNum: number; appointments: Appointment[] }> = []
      for (let d = 0; d < 7; d++) {
        const curr = new Date(startDate)
        curr.setDate(startDate.getDate() + w * 7 + d)
        const dateStr = curr.toISOString().split('T')[0]
        const dayAppts = showSample ? appointments.filter(a => a.date === dateStr) : []
        week.push({ date: dateStr, dayNum: curr.getDate(), appointments: dayAppts })
      }
      weeks.push(week)
    }
    return weeks
  }, [appointments, showSample])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold font-serif text-foreground">Appointments</h2>
          <p className="text-sm text-muted-foreground font-sans mt-1">Manage AI-booked appointments</p>
        </div>
        <div className="flex items-center gap-2 bg-secondary rounded-lg p-1">
          <button onClick={() => setView('list')} className={cn("px-3 py-1.5 rounded-md text-xs font-sans font-medium transition-colors", view === 'list' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>List</button>
          <button onClick={() => setView('calendar')} className={cn("px-3 py-1.5 rounded-md text-xs font-sans font-medium transition-colors", view === 'calendar' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>Calendar</button>
        </div>
      </div>

      {!showSample ? (
        <Card className="shadow-md">
          <CardContent className="py-16 text-center">
            <FiCalendar className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
            <p className="text-lg font-serif text-foreground mb-2">No Appointments</p>
            <p className="text-sm text-muted-foreground font-sans">Enable Sample Data to see example appointments</p>
          </CardContent>
        </Card>
      ) : view === 'list' ? (
        <Card className="shadow-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border/50 bg-secondary/30">
                  <th className="text-left p-3 text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider">Date</th>
                  <th className="text-left p-3 text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider">Time</th>
                  <th className="text-left p-3 text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider">Customer</th>
                  <th className="text-left p-3 text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider">Phone</th>
                  <th className="text-left p-3 text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody>
                {appointments.map((appt) => (
                  <tr key={appt.id} className="border-b border-border/20 hover:bg-secondary/30 transition-colors">
                    <td className="p-3 text-sm font-sans font-medium">{appt.date}</td>
                    <td className="p-3 text-sm font-sans">{appt.time}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center">
                          <FiUser className="w-3 h-3 text-primary" />
                        </div>
                        <span className="text-sm font-sans font-medium">{appt.customerName}</span>
                      </div>
                    </td>
                    <td className="p-3 text-sm font-sans text-muted-foreground">{appt.customerPhone}</td>
                    <td className="p-3">
                      <Badge variant="outline" className={cn("text-xs font-sans border", getStatusColor(appt.status))}>{getStatusLabel(appt.status)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="shadow-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-serif">February - March 2026</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-0">
              {weekDays.map(d => (
                <div key={d} className="p-2 text-center text-xs font-semibold text-muted-foreground font-sans uppercase tracking-wider border-b border-border/30">{d}</div>
              ))}
              {calendarWeeks.map((week, wi) => week.map((day, di) => (
                <div key={`${wi}-${di}`} className="p-2 min-h-[80px] border-b border-r border-border/20 last:border-r-0">
                  <p className="text-xs font-sans text-muted-foreground mb-1">{day.dayNum}</p>
                  {day.appointments.map(a => (
                    <div key={a.id} className="bg-primary/10 text-primary rounded px-1.5 py-0.5 text-[10px] font-sans mb-0.5 truncate">{a.time} {a.customerName.split(' ')[0]}</div>
                  ))}
                </div>
              )))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ─── Knowledge Base Screen ────────────────────────────────────────────────────
function KnowledgeBaseScreen() {
  const { documents, loading: ragLoading, error: ragError, fetchDocuments, uploadDocument, removeDocuments } = useRAGKnowledgeBase()
  const [crawlUrl, setCrawlUrl] = useState('')
  const [crawling, setCrawling] = useState(false)
  const [crawlMessage, setCrawlMessage] = useState('')
  const [businessInfo, setBusinessInfo] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('voicedesk_business_info')
      if (saved) {
        try { return JSON.parse(saved) } catch { /* ignore */ }
      }
    }
    return { name: '', address: '', phone: '', email: '', hours: '' }
  })
  const [businessSaved, setBusinessSaved] = useState(false)
  const [faqs, setFaqs] = useState<FAQ[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('voicedesk_faqs')
      if (saved) {
        try { return JSON.parse(saved) } catch { /* ignore */ }
      }
    }
    return []
  })
  const [newFaq, setNewFaq] = useState({ question: '', answer: '' })
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploadError, setUploadError] = useState('')

  useEffect(() => {
    fetchDocuments(RAG_ID)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadError('')
    const validation = validateFile(file)
    if (!validation.valid) {
      setUploadError(validation.error || 'Invalid file type')
      return
    }
    await uploadDocument(RAG_ID, file)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleDelete = async (fileName: string) => {
    await removeDocuments(RAG_ID, [fileName])
  }

  const handleCrawl = async () => {
    if (!crawlUrl.trim()) return
    setCrawling(true)
    setCrawlMessage('')
    const result = await crawlWebsite(RAG_ID, crawlUrl)
    setCrawling(false)
    if (result.success) {
      setCrawlMessage('Website crawled and indexed successfully!')
      setCrawlUrl('')
      await fetchDocuments(RAG_ID)
    } else {
      setCrawlMessage(result.error || 'Failed to crawl website')
    }
  }

  const handleSaveBusiness = () => {
    localStorage.setItem('voicedesk_business_info', JSON.stringify(businessInfo))
    setBusinessSaved(true)
    setTimeout(() => setBusinessSaved(false), 2000)
  }

  const handleAddFaq = () => {
    if (!newFaq.question.trim() || !newFaq.answer.trim()) return
    const updated = [...faqs, { id: Date.now().toString(), question: newFaq.question, answer: newFaq.answer }]
    setFaqs(updated)
    localStorage.setItem('voicedesk_faqs', JSON.stringify(updated))
    setNewFaq({ question: '', answer: '' })
  }

  const handleDeleteFaq = (id: string) => {
    const updated = faqs.filter(f => f.id !== id)
    setFaqs(updated)
    localStorage.setItem('voicedesk_faqs', JSON.stringify(updated))
  }

  const handleUpdateFaq = (id: string, question: string, answer: string) => {
    const updated = faqs.map(f => f.id === id ? { ...f, question, answer } : f)
    setFaqs(updated)
    localStorage.setItem('voicedesk_faqs', JSON.stringify(updated))
    setEditingFaqId(null)
  }

  const docList = Array.isArray(documents) ? documents : []

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold font-serif text-foreground">Knowledge Base</h2>
        <p className="text-sm text-muted-foreground font-sans mt-1">Configure what your AI receptionist knows</p>
      </div>

      <Tabs defaultValue="documents">
        <TabsList className="font-sans">
          <TabsTrigger value="documents" className="font-sans text-xs">Documents</TabsTrigger>
          <TabsTrigger value="website" className="font-sans text-xs">Website Crawler</TabsTrigger>
          <TabsTrigger value="business" className="font-sans text-xs">Business Info</TabsTrigger>
          <TabsTrigger value="faqs" className="font-sans text-xs">FAQs</TabsTrigger>
        </TabsList>

        <TabsContent value="documents" className="mt-4">
          <Card className="shadow-md">
            <CardHeader>
              <CardTitle className="text-base font-serif">Training Documents</CardTitle>
              <CardDescription className="font-sans text-xs">Upload PDF, DOCX, or TXT files to train your AI receptionist</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3">
                <input ref={fileInputRef} type="file" accept=".pdf,.docx,.txt" className="hidden" onChange={handleUpload} />
                <Button onClick={() => fileInputRef.current?.click()} disabled={ragLoading} className="gap-2 font-sans text-sm">
                  {ragLoading ? <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" /> : <FiUpload className="w-4 h-4" />}
                  Upload Document
                </Button>
                {uploadError && <p className="text-xs text-destructive font-sans">{uploadError}</p>}
                {ragError && <p className="text-xs text-destructive font-sans">{ragError}</p>}
              </div>
              <Separator />
              {ragLoading && docList.length === 0 ? (
                <div className="space-y-3">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : docList.length === 0 ? (
                <div className="text-center py-8">
                  <FiBook className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground font-sans">No documents uploaded yet. Upload a file to get started.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {docList.map((doc) => (
                    <div key={doc.fileName} className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 hover:bg-secondary transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                          <FiBook className="w-4 h-4 text-primary" />
                        </div>
                        <div>
                          <p className="text-sm font-sans font-medium">{doc.fileName}</p>
                          <p className="text-xs text-muted-foreground font-sans">
                            {doc.fileType?.toUpperCase() ?? 'DOC'} {doc.status ? `-- ${doc.status}` : ''}
                          </p>
                        </div>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => handleDelete(doc.fileName)} className="text-destructive hover:text-destructive hover:bg-destructive/10">
                        <FiTrash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="website" className="mt-4">
          <Card className="shadow-md">
            <CardHeader>
              <CardTitle className="text-base font-serif">Website Crawler</CardTitle>
              <CardDescription className="font-sans text-xs">Index a website to add its content to the knowledge base</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex-1 relative">
                  <FiGlobe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="https://your-business-website.com" className="pl-9 font-sans text-sm" value={crawlUrl} onChange={(e) => setCrawlUrl(e.target.value)} />
                </div>
                <Button onClick={handleCrawl} disabled={crawling || !crawlUrl.trim()} className="gap-2 font-sans text-sm">
                  {crawling ? <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" /> : <FiGlobe className="w-4 h-4" />}
                  Crawl & Index
                </Button>
              </div>
              {crawlMessage && (
                <div className={cn("p-3 rounded-lg text-sm font-sans flex items-center gap-2", crawlMessage.includes('success') ? 'bg-green-50 text-green-700' : 'bg-destructive/10 text-destructive')}>
                  {crawlMessage.includes('success') ? <FiCheck className="w-4 h-4" /> : <FiAlertCircle className="w-4 h-4" />}
                  {crawlMessage}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="business" className="mt-4">
          <Card className="shadow-md">
            <CardHeader>
              <CardTitle className="text-base font-serif">Business Information</CardTitle>
              <CardDescription className="font-sans text-xs">Basic details about your business</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="font-sans text-xs">Business Name</Label>
                  <Input className="mt-1.5 font-sans text-sm" placeholder="Heritage Dental" value={businessInfo.name} onChange={(e) => setBusinessInfo((prev: typeof businessInfo) => ({ ...prev, name: e.target.value }))} />
                </div>
                <div>
                  <Label className="font-sans text-xs">Phone</Label>
                  <Input className="mt-1.5 font-sans text-sm" placeholder="(555) 000-0000" value={businessInfo.phone} onChange={(e) => setBusinessInfo((prev: typeof businessInfo) => ({ ...prev, phone: e.target.value }))} />
                </div>
                <div>
                  <Label className="font-sans text-xs">Email</Label>
                  <Input className="mt-1.5 font-sans text-sm" type="email" placeholder="info@business.com" value={businessInfo.email} onChange={(e) => setBusinessInfo((prev: typeof businessInfo) => ({ ...prev, email: e.target.value }))} />
                </div>
                <div>
                  <Label className="font-sans text-xs">Address</Label>
                  <Input className="mt-1.5 font-sans text-sm" placeholder="450 Heritage Blvd, Suite 200" value={businessInfo.address} onChange={(e) => setBusinessInfo((prev: typeof businessInfo) => ({ ...prev, address: e.target.value }))} />
                </div>
              </div>
              <div>
                <Label className="font-sans text-xs">Hours of Operation</Label>
                <Textarea className="mt-1.5 font-sans text-sm" rows={3} placeholder="Mon-Fri: 8AM-6PM&#10;Sat: 9AM-2PM&#10;Sun: Closed" value={businessInfo.hours} onChange={(e) => setBusinessInfo((prev: typeof businessInfo) => ({ ...prev, hours: e.target.value }))} />
              </div>
              <div className="flex items-center gap-3">
                <Button onClick={handleSaveBusiness} className="font-sans text-sm gap-2">
                  <FiCheck className="w-4 h-4" />
                  Save Business Info
                </Button>
                {businessSaved && <span className="text-xs text-green-600 font-sans">Saved successfully!</span>}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="faqs" className="mt-4">
          <Card className="shadow-md">
            <CardHeader>
              <CardTitle className="text-base font-serif">Frequently Asked Questions</CardTitle>
              <CardDescription className="font-sans text-xs">Add Q&A pairs for your AI receptionist to reference</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3 p-4 bg-secondary/30 rounded-lg">
                <div>
                  <Label className="font-sans text-xs">Question</Label>
                  <Input className="mt-1.5 font-sans text-sm" placeholder="What are your office hours?" value={newFaq.question} onChange={(e) => setNewFaq(prev => ({ ...prev, question: e.target.value }))} />
                </div>
                <div>
                  <Label className="font-sans text-xs">Answer</Label>
                  <Textarea className="mt-1.5 font-sans text-sm" rows={2} placeholder="We are open Monday through Friday..." value={newFaq.answer} onChange={(e) => setNewFaq(prev => ({ ...prev, answer: e.target.value }))} />
                </div>
                <Button onClick={handleAddFaq} disabled={!newFaq.question.trim() || !newFaq.answer.trim()} className="gap-2 font-sans text-sm">
                  <FiPlus className="w-4 h-4" />
                  Add FAQ
                </Button>
              </div>
              <Separator />
              {faqs.length === 0 ? (
                <div className="text-center py-6">
                  <p className="text-sm text-muted-foreground font-sans">No FAQs added yet. Add your first Q&A pair above.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {faqs.map((faq) => (
                    <div key={faq.id} className="p-4 rounded-lg bg-secondary/50 space-y-2">
                      {editingFaqId === faq.id ? (
                        <FaqEditor faq={faq} onSave={(q, a) => handleUpdateFaq(faq.id, q, a)} onCancel={() => setEditingFaqId(null)} />
                      ) : (
                        <>
                          <div className="flex items-start justify-between">
                            <p className="text-sm font-sans font-semibold text-foreground">Q: {faq.question}</p>
                            <div className="flex items-center gap-1">
                              <Button variant="ghost" size="sm" onClick={() => setEditingFaqId(faq.id)} className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground">
                                <FiActivity className="w-3.5 h-3.5" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => handleDeleteFaq(faq.id)} className="h-7 w-7 p-0 text-destructive hover:text-destructive hover:bg-destructive/10">
                                <FiTrash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </div>
                          <p className="text-sm font-sans text-muted-foreground">A: {faq.answer}</p>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ─── FAQ Editor ───────────────────────────────────────────────────────────────
function FaqEditor({ faq, onSave, onCancel }: { faq: FAQ; onSave: (q: string, a: string) => void; onCancel: () => void }) {
  const [q, setQ] = useState(faq.question)
  const [a, setA] = useState(faq.answer)
  return (
    <div className="space-y-2">
      <Input value={q} onChange={(e) => setQ(e.target.value)} className="font-sans text-sm" />
      <Textarea value={a} onChange={(e) => setA(e.target.value)} rows={2} className="font-sans text-sm" />
      <div className="flex items-center gap-2">
        <Button size="sm" onClick={() => onSave(q, a)} className="font-sans text-xs gap-1"><FiCheck className="w-3 h-3" /> Save</Button>
        <Button size="sm" variant="ghost" onClick={onCancel} className="font-sans text-xs">Cancel</Button>
      </div>
    </div>
  )
}

// ─── Chat Widget ──────────────────────────────────────────────────────────────
function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [chatError, setChatError] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  const handleSend = async () => {
    if (!inputValue.trim() || chatLoading) return
    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: inputValue.trim(),
      timestamp: new Date().toLocaleTimeString(),
    }
    setMessages(prev => [...prev, userMsg])
    setInputValue('')
    setChatLoading(true)
    setChatError('')

    try {
      const result = await callAIAgent(userMsg.content, DASHBOARD_ASSISTANT_ID)
      if (result.success) {
        const agentMessage = result.response?.result?.message || extractText(result.response) || 'I received your message.'
        const insights = Array.isArray(result.response?.result?.insights) ? result.response.result.insights : []
        const suggestions = Array.isArray(result.response?.result?.suggestions) ? result.response.result.suggestions : []
        const assistantMsg: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: agentMessage,
          insights,
          suggestions,
          timestamp: new Date().toLocaleTimeString(),
        }
        setMessages(prev => [...prev, assistantMsg])
      } else {
        setChatError(result.error || 'Failed to get response')
        const errMsg: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: 'I apologize, but I was unable to process your request. Please try again.',
          timestamp: new Date().toLocaleTimeString(),
        }
        setMessages(prev => [...prev, errMsg])
      }
    } catch {
      setChatError('Network error. Please try again.')
    } finally {
      setChatLoading(false)
    }
  }

  return (
    <>
      {!isOpen && (
        <button onClick={() => setIsOpen(true)} className="fixed bottom-6 right-6 z-[9999] w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg hover:shadow-xl transition-all duration-300 flex items-center justify-center hover:scale-105" aria-label="Open chat assistant">
          <FiMessageSquare className="w-6 h-6" />
        </button>
      )}

      {isOpen && (
        <div className="fixed bottom-6 right-6 z-[9999] w-[360px] h-[520px] bg-card rounded-xl shadow-2xl border border-border/40 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-primary text-primary-foreground">
            <div className="flex items-center gap-2">
              <FiMessageSquare className="w-4 h-4" />
              <span className="text-sm font-sans font-semibold">Dashboard Assistant</span>
            </div>
            <button onClick={() => setIsOpen(false)} className="hover:bg-white/20 rounded p-1 transition-colors">
              <FiX className="w-4 h-4" />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <div className="text-center py-8">
                <FiMessageSquare className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground font-sans">Ask me anything about your receptionist performance, calls, or appointments.</p>
              </div>
            )}
            {messages.map((msg) => (
              <div key={msg.id} className={cn("flex", msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div className={cn("max-w-[85%] rounded-lg px-3 py-2", msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground')}>
                  <div className="text-sm font-sans">{renderMarkdown(msg.content)}</div>
                  {Array.isArray(msg.insights) && msg.insights.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {msg.insights.map((insight, i) => (
                        <div key={i} className="bg-background/50 rounded-md p-2">
                          <p className="text-xs font-sans font-semibold">{insight.title}</p>
                          <p className="text-xs font-sans text-muted-foreground">{insight.detail}</p>
                          {insight.metric && <Badge variant="outline" className="mt-1 text-[10px] font-sans">{insight.metric}</Badge>}
                        </div>
                      ))}
                    </div>
                  )}
                  {Array.isArray(msg.suggestions) && msg.suggestions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {msg.suggestions.map((s, i) => (
                        <button key={i} onClick={() => { setInputValue(s) }} className="text-[10px] font-sans px-2 py-1 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors">{s}</button>
                      ))}
                    </div>
                  )}
                  <p className="text-[10px] mt-1 opacity-60 font-sans">{msg.timestamp}</p>
                </div>
              </div>
            ))}
            {chatLoading && (
              <div className="flex justify-start">
                <div className="bg-secondary rounded-lg px-3 py-2 flex items-center gap-2">
                  <div className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs text-muted-foreground font-sans">Thinking...</span>
                </div>
              </div>
            )}
            {chatError && !chatLoading && (
              <div className="p-2 bg-destructive/10 rounded-lg text-xs text-destructive font-sans flex items-center gap-1">
                <FiAlertCircle className="w-3 h-3 flex-shrink-0" />
                {chatError}
              </div>
            )}
          </div>

          <div className="p-3 border-t border-border/30">
            <div className="flex items-center gap-2">
              <Input placeholder="Ask a question..." className="flex-1 font-sans text-sm h-9" value={inputValue} onChange={(e) => setInputValue(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() } }} disabled={chatLoading} />
              <Button size="sm" onClick={handleSend} disabled={chatLoading || !inputValue.trim()} className="h-9 w-9 p-0">
                <FiSend className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// ─── Page Component ───────────────────────────────────────────────────────────
export default function Page() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard')
  const [showSample, setShowSample] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Voice agent state
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>('idle')
  const [callDuration, setCallDuration] = useState(0)
  const [transcript, setTranscript] = useState<string[]>([])
  const wsRef = useRef<WebSocket | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const nextPlayTimeRef = useRef(0)
  const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const isMutedRef = useRef(false)
  const sampleRateRef = useRef(24000)

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      endVoiceCall()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const startVoiceCall = useCallback(async () => {
    setVoiceStatus('connecting')
    setTranscript([])
    setCallDuration(0)
    setActiveAgentId(VOICE_AGENT_ID)
    nextPlayTimeRef.current = 0

    try {
      // 1. Start session
      const res = await fetch('https://voice-sip.studio.lyzr.ai/session/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: VOICE_AGENT_ID }),
      })
      if (!res.ok) throw new Error('Failed to start voice session')
      const data = await res.json()
      const wsUrl = data.wsUrl
      const sampleRate = data.audioConfig?.sampleRate || 24000
      sampleRateRef.current = sampleRate

      // 2. Get microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      // 3. Create audio context
      const audioContext = new AudioContext({ sampleRate })
      audioContextRef.current = audioContext

      // 4. Set up microphone processing
      const source = audioContext.createMediaStreamSource(stream)
      const processor = audioContext.createScriptProcessor(4096, 1, 1)
      processorRef.current = processor

      // Connect through silent gain node (NOT to destination)
      const silentGain = audioContext.createGain()
      silentGain.gain.value = 0
      silentGain.connect(audioContext.destination)
      source.connect(processor)
      processor.connect(silentGain)

      // 5. Connect WebSocket
      const ws = new WebSocket(wsUrl)
      wsRef.current = ws

      ws.onopen = () => {
        setVoiceStatus('connected')
        // Start duration timer
        durationIntervalRef.current = setInterval(() => {
          setCallDuration(prev => prev + 1)
        }, 1000)
      }

      // Send microphone audio
      processor.onaudioprocess = (e) => {
        if (isMutedRef.current) return
        if (ws.readyState !== WebSocket.OPEN) return
        const inputData = e.inputBuffer.getChannelData(0)
        const pcm16 = new Int16Array(inputData.length)
        for (let i = 0; i < inputData.length; i++) {
          const s = Math.max(-1, Math.min(1, inputData[i]))
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF
        }
        const uint8 = new Uint8Array(pcm16.buffer)
        let binary = ''
        for (let i = 0; i < uint8.length; i++) {
          binary += String.fromCharCode(uint8[i])
        }
        const base64Audio = btoa(binary)
        ws.send(JSON.stringify({ type: 'audio', audio: base64Audio, sampleRate }))
      }

      // Receive messages
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          if (msg.type === 'audio' && msg.audio) {
            // Decode and play audio
            playAudioChunk(msg.audio, audioContext)
            setVoiceStatus('speaking')
          } else if (msg.type === 'transcript') {
            const role = msg.role === 'user' ? 'You' : 'AI'
            const text = msg.text || msg.content || ''
            if (text) {
              setTranscript(prev => [...prev, `${role}: ${text}`])
            }
            if (msg.role === 'user') setVoiceStatus('listening')
          } else if (msg.type === 'thinking') {
            setVoiceStatus('listening')
          } else if (msg.type === 'clear') {
            // Clear any pending audio
            nextPlayTimeRef.current = 0
          } else if (msg.type === 'error') {
            setTranscript(prev => [...prev, `System: Error - ${msg.message || 'Unknown error'}`])
          }
        } catch {
          // Non-JSON message, ignore
        }
      }

      ws.onerror = () => {
        setVoiceStatus('disconnected')
        setTranscript(prev => [...prev, 'System: Connection error occurred.'])
      }

      ws.onclose = () => {
        setVoiceStatus('disconnected')
        if (durationIntervalRef.current) clearInterval(durationIntervalRef.current)
      }
    } catch (err) {
      setVoiceStatus('disconnected')
      const errMsg = err instanceof Error ? err.message : 'Failed to connect'
      setTranscript(prev => [...prev, `System: ${errMsg}`])
    }
  }, [])

  const playAudioChunk = useCallback((base64Audio: string, audioContext: AudioContext) => {
    try {
      const binaryStr = atob(base64Audio)
      const bytes = new Uint8Array(binaryStr.length)
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i)
      }
      const pcm16 = new Int16Array(bytes.buffer)
      const float32 = new Float32Array(pcm16.length)
      for (let i = 0; i < pcm16.length; i++) {
        float32[i] = pcm16[i] / 32768
      }
      const audioBuffer = audioContext.createBuffer(1, float32.length, sampleRateRef.current)
      audioBuffer.getChannelData(0).set(float32)
      const sourceNode = audioContext.createBufferSource()
      sourceNode.buffer = audioBuffer
      sourceNode.connect(audioContext.destination)
      const now = audioContext.currentTime
      const startTime = Math.max(now, nextPlayTimeRef.current)
      sourceNode.start(startTime)
      nextPlayTimeRef.current = startTime + audioBuffer.duration
    } catch {
      // Audio decode error, silently skip
    }
  }, [])

  const endVoiceCall = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    if (processorRef.current) {
      processorRef.current.disconnect()
      processorRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {})
      audioContextRef.current = null
    }
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current)
      durationIntervalRef.current = null
    }
    nextPlayTimeRef.current = 0
    setVoiceStatus('disconnected')
    setActiveAgentId(null)
  }, [])

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex">
        <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

        <div className="flex-1 flex flex-col min-h-screen overflow-hidden">
          <header className="h-14 border-b border-border/30 flex items-center justify-between px-6 bg-card/50">
            <div />
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Label htmlFor="sample-toggle" className="text-xs font-sans text-muted-foreground">Sample Data</Label>
                <Switch id="sample-toggle" checked={showSample} onCheckedChange={setShowSample} />
              </div>
            </div>
          </header>

          <main className="flex-1 overflow-y-auto p-6">
            {activeTab === 'dashboard' && (
              <DashboardScreen calls={MOCK_CALLS} appointments={MOCK_APPOINTMENTS} showSample={showSample} voiceStatus={voiceStatus} onStartCall={startVoiceCall} onEndCall={endVoiceCall} callDuration={callDuration} transcript={transcript} />
            )}
            {activeTab === 'calls' && (
              <CallLogScreen calls={MOCK_CALLS} showSample={showSample} />
            )}
            {activeTab === 'appointments' && (
              <AppointmentsScreen appointments={MOCK_APPOINTMENTS} showSample={showSample} />
            )}
            {activeTab === 'knowledge' && (
              <KnowledgeBaseScreen />
            )}
          </main>

          <div className="p-4 border-t border-border/30 bg-card/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <div className={cn("w-2 h-2 rounded-full", activeAgentId === VOICE_AGENT_ID ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/30')} />
                  <span className="text-[10px] text-muted-foreground font-sans">Voice Receptionist</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className={cn("w-2 h-2 rounded-full", activeAgentId === DASHBOARD_ASSISTANT_ID ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/30')} />
                  <span className="text-[10px] text-muted-foreground font-sans">Dashboard Assistant</span>
                </div>
              </div>
              <span className="text-[10px] text-muted-foreground font-sans">VoiceDesk AI -- Powered by Lyzr</span>
            </div>
          </div>
        </div>

        <ChatWidget />
      </div>
    </ErrorBoundary>
  )
}

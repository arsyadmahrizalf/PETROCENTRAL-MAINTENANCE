/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  getNotifications, 
  markNotificationAsRead, 
  markAllNotificationsAsRead, 
  clearAllNotifications 
} from '../utils/enterpriseHelpers';
import { InAppNotification } from '../types';
import { 
  Bell, 
  Check, 
  CheckCheck, 
  Trash2, 
  Clock, 
  AlertTriangle, 
  X, 
  Wrench, 
  ShieldAlert, 
  UserCheck, 
  Package, 
  BadgeHelp,
  CheckCircle,
  XCircle,
  Calendar
} from 'lucide-react';

interface NotificationCenterProps {
  currentUser: {
    full_name: string;
    role: string;
  };
}

export default function NotificationCenter({ currentUser }: NotificationCenterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load and refresh notifications state
  const loadNotifications = () => {
    setNotifications(getNotifications());
  };

  useEffect(() => {
    loadNotifications();
    
    // Add custom listener for real-time reactivity
    window.addEventListener('cmms_notification_update', loadNotifications);
    
    // Close dropdown on clicking outside
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    
    return () => {
      window.removeEventListener('cmms_notification_update', loadNotifications);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const unreadCount = useMemo(() => {
    return notifications.filter(n => !n.isRead).length;
  }, [notifications]);

  const getNotifMeta = (type: InAppNotification['type']) => {
    switch (type) {
      case 'pm_soon':
        return {
          icon: <Calendar className="w-4 h-4 text-emerald-600" />,
          bg: 'bg-emerald-50 border-emerald-250'
        };
      case 'pm_overdue':
        return {
          icon: <AlertTriangle className="w-4 h-4 text-amber-600" />,
          bg: 'bg-amber-50 border-amber-250'
        };
      case 'low_stock':
        return {
          icon: <Package className="w-4 h-4 text-orange-600" />,
          bg: 'bg-orange-50 border-orange-200 animate-pulse'
        };
      case 'pending_approval':
        return {
          icon: <ShieldAlert className="w-4 h-4 text-indigo-600" />,
          bg: 'bg-indigo-50 border-indigo-250'
        };
      case 'critical_wo':
        return {
          icon: <AlertTriangle className="w-4 h-4 text-rose-600" />,
          bg: 'bg-rose-50 border-rose-250'
        };
      case 'm_approved':
        return {
          icon: <CheckCircle className="w-4 h-4 text-emerald-600" />,
          bg: 'bg-emerald-50 border-emerald-200'
        };
      case 'm_rejected':
        return {
          icon: <XCircle className="w-4 h-4 text-rose-600" />,
          bg: 'bg-rose-50 border-rose-200'
        };
      default:
        return {
          icon: <Wrench className="w-4 h-4 text-slate-600" />,
          bg: 'bg-slate-50 border-slate-200'
        };
    }
  };

  // Human-readable time representation
  const formatTime = (isoString: string) => {
    const d = new Date(isoString);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    if (diffMs < 60000) return 'Baru saja';
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 60) return `${diffMins} menit lalu`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} jam lalu`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} hari lalu`;
  };

  return (
    <div className="relative" ref={dropdownRef} id="notification-center-widget">
      {/* Dynamic Bell Icon Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`p-2.5 rounded-xl border transition-all cursor-pointer relative flex items-center justify-center ${
          isOpen 
            ? 'bg-blue-50 border-blue-300 text-blue-600 shadow-xs' 
            : 'bg-slate-100 hover:bg-slate-150 text-slate-700 border-slate-200'
        }`}
        id="bell-notification-trigger"
        title="Pusat Notifikasi CMMS"
      >
        <Bell className={`w-4 h-4 ${unreadCount > 0 ? 'animate-bounce' : ''}`} />
        
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-black text-white shadow-xs border-2 border-white leading-none">
            {unreadCount}
          </span>
        )}
      </button>

      {/* Floating Interactive Popover Panel */}
      {isOpen && (
        <div className="absolute right-0 mt-3 w-80 md:w-96 bg-white border border-slate-250 rounded-2xl shadow-xl z-55 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          
          {/* Header Controls */}
          <div className="bg-slate-50 px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-black text-xs uppercase tracking-wider text-slate-800">
                Pusat Notifikasi ({unreadCount})
              </h3>
              {unreadCount > 0 && (
                <span className="bg-blue-100 text-blue-800 text-[9px] font-bold px-2 py-0.5 rounded-full">
                  Baru
                </span>
              )}
            </div>
            
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  onClick={() => {
                    markAllNotificationsAsRead();
                  }}
                  className="p-1 px-2 text-[10px] font-bold text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-all cursor-pointer flex items-center gap-1"
                  title="Tandai semua telah dibaca"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Selesai</span>
                </button>
              )}
              
              {notifications.length > 0 && (
                <button
                  onClick={() => {
                    clearAllNotifications();
                  }}
                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-all cursor-pointer"
                  title="Bersihkan Semua"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button 
                onClick={() => setIsOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* List Section */}
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="py-12 text-center text-slate-400 space-y-2">
                <div className="inline-flex p-3 bg-slate-50 border border-slate-200 rounded-2xl text-slate-400">
                  <Check className="w-5 h-5 text-slate-400" />
                </div>
                <p className="text-xs font-bold text-slate-500">Semua Masalah Beres!</p>
                <p className="text-[10px] text-slate-400 max-w-xs mx-auto px-5">Tidak ada peringatan stock, keterlambatan PM, atau work order yang membutuhkan review kritis saat ini.</p>
              </div>
            ) : (
              notifications.map((notif) => {
                const meta = getNotifMeta(notif.type);
                return (
                  <div
                    key={notif.id}
                    onClick={() => {
                      if (!notif.isRead) markNotificationAsRead(notif.id);
                    }}
                    className={`p-4 flex items-start gap-3 hover:bg-slate-50/75 transition-colors cursor-pointer relative ${
                      !notif.isRead ? 'bg-indigo-50/20' : ''
                    }`}
                  >
                    {/* Status dot */}
                    {!notif.isRead && (
                      <span className="absolute left-1.5 top-5 h-2 w-2 rounded-full bg-blue-600"></span>
                    )}

                    {/* Left Icon Badge */}
                    <div className={`p-2 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${meta.bg}`}>
                      {meta.icon}
                    </div>

                    {/* Middle Text Content */}
                    <div className="flex-1 min-w-0 space-y-1 text-left">
                      <div className="flex items-center justify-between gap-1">
                        <h4 className={`text-xs truncate ${!notif.isRead ? 'font-black text-slate-900' : 'font-medium text-slate-650'}`}>
                          {notif.title}
                        </h4>
                        <span className="text-[9px] text-slate-400 shrink-0 font-mono flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" />
                          <span>{formatTime(notif.timestamp)}</span>
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-normal font-medium max-w-xs break-words">
                        {notif.message}
                      </p>
                      
                      {notif.referenceNumber && (
                        <div className="pt-1 select-all">
                          <span className="text-[9px] font-mono font-bold bg-slate-105 border border-slate-200 rounded px-1.5 py-0.5 text-slate-500">
                            ID/Ref: {notif.referenceNumber}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Mark as read button */}
                    {!notif.isRead && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          markNotificationAsRead(notif.id);
                        }}
                        className="p-1 rounded-md text-slate-300 hover:text-blue-600 hover:bg-blue-50 transition-all shrink-0 self-center"
                        title="Tandai telah dibaca"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Footer of Notification drawer */}
          {notifications.length > 0 && (
            <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-200 text-center">
              <span className="text-[10px] text-slate-400 font-mono">
                Log Tersedia Lokal • Total {notifications.length} Alerts
              </span>
            </div>
          )}

        </div>
      )}
    </div>
  );
}

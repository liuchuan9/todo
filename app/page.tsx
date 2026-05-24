"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { Check, Edit2, LogOut, Plus, Trash2, X } from "lucide-react";
import supabaseClient from "../lib/supabaseClient";

type Todo = {
  id: number;
  content: string;
  is_complete: boolean;
  inserted_at: string;
};

type Toast = {
  id: number;
  message: string;
  type: "success" | "error";
};

// 不在代码中暴露默认凭据

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [todos, setTodos] = useState<Todo[]>([]);
  const [content, setContent] = useState("");
  const [loadingTodos, setLoadingTodos] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<"all" | "active" | "completed">("all");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const ITEMS_PER_PAGE = 10;

  // 初始化认证状态
  useEffect(() => {
    supabaseClient.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabaseClient.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  // 当 session 改变时获取 todos
  useEffect(() => {
    if (!session) {
      setTodos([]);
      return;
    }
    fetchTodos(session.access_token);
  }, [session]);

  // Toast 自动消失
  useEffect(() => {
    const timer = setInterval(() => {
      setToasts((prev) => prev.slice(1));
    }, 3000);

    return () => clearInterval(timer);
  }, []);

  // 搜索和过滤改变时重置页码
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterStatus]);

  function showToast(message: string, type: "success" | "error" = "success") {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
  }

  function getAuthHeaders(accessToken?: string): Record<string, string> {
    const token = accessToken || session?.access_token || "";
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  }

  async function fetchTodos(accessToken: string) {
    setLoadingTodos(true);

    try {
      const res = await fetch("/api/todos", {
        headers: getAuthHeaders(accessToken),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.error || "Failed to load todos");
      }

      const data = await res.json();
      setTodos(data || []);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Failed to load todos",
        "error"
      );
    } finally {
      setLoadingTodos(false);
    }
  }

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError(null);

    // 基本输入校验：确保提供了看起来像邮箱的地址
    if (!authEmail || !authEmail.includes("@")) {
      setAuthError("请输入有效的邮箱地址");
      setAuthLoading(false);
      return;
    }
    try {
      if (authMode === "login") {
        const { error } = await supabaseClient.auth.signInWithPassword({
          email: authEmail,
          password: authPassword,
        });

        if (error) throw error;
        showToast("登录成功", "success");
      } else {
        const { error } = await supabaseClient.auth.signUp({
          email: authEmail,
          password: authPassword,
        });

        if (error) throw error;
        showToast("账号创建成功。如果需要确认，请检查邮箱", "success");
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "认证失败";
      setAuthError(message);
      showToast(message, "error");
    } finally {
      setAuthLoading(false);
    }
  }

  async function signOut() {
    await supabaseClient.auth.signOut();
    setAuthEmail("");
    setAuthPassword("");
    showToast("已退出登录", "success");
  }

  async function addTodo(e?: React.FormEvent) {
    e?.preventDefault();
    if (!content.trim()) return;

    try {
      const res = await fetch("/api/todos", {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ content: content.trim() }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.error || "Failed to add todo");
      }

      setContent("");
      showToast("待办事项已添加", "success");
      if (session) {
        fetchTodos(session.access_token);
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "添加待办事项失败",
        "error"
      );
    }
  }

  async function toggleTodo(id: number, is_complete: boolean) {
    try {
      const res = await fetch("/api/todos", {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({ id, is_complete: !is_complete }),
      });

      if (!res.ok) throw new Error("Error updating todo");
      if (session) {
        fetchTodos(session.access_token);
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "更新待办事项失败",
        "error"
      );
    }
  }

  async function deleteTodo(id: number) {
    try {
      const res = await fetch(`/api/todos?id=${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      if (!res.ok) throw new Error("Error deleting todo");
      showToast("待办事项已删除", "success");
      if (session) {
        fetchTodos(session.access_token);
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "删除待办事项失败",
        "error"
      );
    }
  }

  async function updateTodo(id: number, newContent: string) {
    if (!newContent.trim()) {
      showToast("内容不能为空", "error");
      return;
    }

    try {
      const res = await fetch("/api/todos", {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({ id, content: newContent.trim() }),
      });

      if (!res.ok) throw new Error("Error updating todo");
      setEditingId(null);
      setEditContent("");
      showToast("待办事项已更新", "success");
      if (session) {
        fetchTodos(session.access_token);
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "更新待办事项失败",
        "error"
      );
    }
  }

  function startEdit(todo: Todo) {
    setEditingId(todo.id);
    setEditContent(todo.content);
  }

  const sortedTodos = useMemo(() => {
    return [...todos].sort((a, b) => {
      if (a.is_complete === b.is_complete) {
        return (
          new Date(b.inserted_at).getTime() - new Date(a.inserted_at).getTime()
        );
      }
      return a.is_complete ? 1 : -1;
    });
  }, [todos]);

  const filteredTodos = useMemo(() => {
    return sortedTodos.filter((todo) => {
      const matchesSearch = todo.content
        .toLowerCase()
        .includes(searchQuery.toLowerCase());
      const matchesFilter =
        filterStatus === "all" ||
        (filterStatus === "active" && !todo.is_complete) ||
        (filterStatus === "completed" && todo.is_complete);
      return matchesSearch && matchesFilter;
    });
  }, [sortedTodos, searchQuery, filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredTodos.length / ITEMS_PER_PAGE));
  const paginatedTodos = filteredTodos.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const stats = {
    total: todos.length,
    completed: todos.filter((t) => t.is_complete).length,
    active: todos.filter((t) => !t.is_complete).length,
  };

  // 加载状态
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-black text-zinc-700 dark:text-zinc-300">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <p className="mt-4">加载中...</p>
        </div>
      </div>
    );
  }

  // 未登录状态 - 显示登录表单
  if (!session) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-zinc-50 to-zinc-100 dark:from-black dark:to-zinc-900 p-4 sm:p-8 flex items-center justify-center">
        <div className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-2xl shadow-xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8">
          <h1 className="text-3xl font-bold text-black dark:text-white mb-2">
            待办事项
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400 mb-6">
            请先登录，才能访问你的待办列表
          </p>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <input
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-3 text-black dark:text-white outline-none focus:border-blue-500 dark:focus:border-blue-400"
                type="text"
                placeholder="账号/邮箱"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <input
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-3 text-black dark:text-white outline-none focus:border-blue-500 dark:focus:border-blue-400"
                type="password"
                placeholder="密码"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                required
              />
            </div>

            {authError && (
              <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 p-3 rounded">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 py-3 text-white font-medium transition-colors"
            >
              {authLoading
                ? "处理中..."
                : authMode === "login"
                  ? "登录"
                  : "注册"}
            </button>
          </form>

          {/* 不在页面上展示默认账号/密码 */}

          <button
            type="button"
            onClick={() => {
              setAuthMode(authMode === "login" ? "register" : "login");
              setAuthError(null);
            }}
            className="mt-4 w-full text-sm text-blue-600 dark:text-blue-400 hover:underline"
          >
            {authMode === "login"
              ? "没有账号？去注册"
              : "已有账号？去登录"}
          </button>
        </div>
      </div>
    );
  }

  // 已登录状态 - 显示待办事项列表
  return (
    <div className="min-h-screen bg-gradient-to-br from-zinc-50 to-zinc-100 dark:from-black dark:to-zinc-900 p-4 sm:p-8">
      <div className="max-w-3xl mx-auto">
        {/* 头部 */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-4xl sm:text-5xl font-bold text-black dark:text-white mb-2">
              My Todo List
            </h1>
            <p className="text-zinc-600 dark:text-zinc-400">
              当前登录：{session.user.email || "Unknown"}
            </p>
          </div>
          <button
            onClick={signOut}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors"
          >
            <LogOut size={16} />
            退出登录
          </button>
        </div>

        {/* 统计卡片 */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4 mb-8">
          <div className="bg-white dark:bg-zinc-800 rounded-lg p-4 shadow-sm border border-zinc-200 dark:border-zinc-700">
            <div className="text-2xl sm:text-3xl font-bold text-blue-600 dark:text-blue-400">
              {stats.total}
            </div>
            <div className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              Total
            </div>
          </div>
          <div className="bg-white dark:bg-zinc-800 rounded-lg p-4 shadow-sm border border-zinc-200 dark:border-zinc-700">
            <div className="text-2xl sm:text-3xl font-bold text-green-600 dark:text-green-400">
              {stats.completed}
            </div>
            <div className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              Completed
            </div>
          </div>
          <div className="bg-white dark:bg-zinc-800 rounded-lg p-4 shadow-sm border border-zinc-200 dark:border-zinc-700">
            <div className="text-2xl sm:text-3xl font-bold text-orange-600 dark:text-orange-400">
              {stats.active}
            </div>
            <div className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              Active
            </div>
          </div>
        </div>

        {/* 添加待办事项表单 */}
        <form onSubmit={addTodo} className="mb-8">
          <div className="flex gap-2 bg-white dark:bg-zinc-800 rounded-lg shadow-sm p-2 border border-zinc-200 dark:border-zinc-700">
            <input
              className="flex-1 bg-transparent border-0 px-4 py-3 text-black dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 outline-none"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="添加新任务..."
            />
            <button
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 sm:px-6 py-3 rounded-md transition-colors font-medium flex items-center gap-2 disabled:opacity-50"
              type="submit"
              disabled={loadingTodos}
            >
              <Plus size={18} />
              <span className="hidden sm:inline">
                {loadingTodos ? "添加中..." : "添加"}
              </span>
            </button>
          </div>
        </form>

        {/* 搜索和过滤 */}
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <input
            className="flex-1 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-4 py-2 text-black dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 outline-none focus:border-blue-500 dark:focus:border-blue-400"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索任务..."
          />
          <div className="flex gap-2">
            {(["all", "active", "completed"] as const).map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`px-3 sm:px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  filterStatus === status
                    ? "bg-blue-600 text-white"
                    : "bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700"
                }`}
              >
                {status === "all"
                  ? "全部"
                  : status === "active"
                    ? "进行中"
                    : "已完成"}
              </button>
            ))}
          </div>
        </div>

        {/* 待办事项列表 */}
        <div className="space-y-3">
          {loadingTodos && !todos.length ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              <p className="mt-4 text-zinc-600 dark:text-zinc-400">
                加载中...
              </p>
            </div>
          ) : filteredTodos.length === 0 ? (
            <div className="text-center py-12 bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700">
              <p className="text-zinc-500 dark:text-zinc-400">
                {todos.length === 0
                  ? "还没有任务。添加一个来开始吧！"
                  : "没有找到匹配的任务。"}
              </p>
            </div>
          ) : (
            paginatedTodos.map((todo, idx) => (
              <div
                key={todo.id}
                className="animate-in fade-in slide-in-from-top-2 duration-300 bg-white dark:bg-zinc-800 rounded-lg p-4 shadow-sm hover:shadow-md transition-all group border border-zinc-200 dark:border-zinc-700"
                style={{ animationDelay: `${idx * 50}ms` }}
              >
                {editingId === todo.id ? (
                  <div className="flex gap-2 items-center">
                    <input
                      autoFocus
                      className="flex-1 bg-zinc-100 dark:bg-zinc-700 border border-zinc-300 dark:border-zinc-600 rounded px-3 py-2 text-black dark:text-white outline-none focus:border-blue-500"
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter")
                          updateTodo(todo.id, editContent);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                    />
                    <button
                      onClick={() => updateTodo(todo.id, editContent)}
                      className="bg-green-600 hover:bg-green-700 text-white p-2 rounded transition-colors"
                    >
                      <Check size={18} />
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="bg-zinc-400 hover:bg-zinc-500 text-white p-2 rounded transition-colors"
                    >
                      <X size={18} />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={todo.is_complete}
                        onChange={() => toggleTodo(todo.id, todo.is_complete)}
                        className="w-5 h-5 rounded cursor-pointer text-blue-600 dark:bg-zinc-700 dark:border-zinc-600"
                      />
                      <span
                        className={`flex-1 truncate text-sm sm:text-base ${
                          todo.is_complete
                            ? "line-through text-zinc-400 dark:text-zinc-500"
                            : "text-black dark:text-white"
                        }`}
                        title={todo.content}
                      >
                        {todo.content}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 ml-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => startEdit(todo)}
                        className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 p-1.5 transition-colors"
                        title="编辑"
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        onClick={() => deleteTodo(todo.id)}
                        className="text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 p-1.5 transition-colors"
                        title="删除"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* 分页 */}
        {totalPages > 1 && (
          <div className="mt-8 flex flex-col items-center gap-4">
            <div className="flex gap-2 flex-wrap justify-center">
              <button
                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
              >
                ← 上一页
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                (page) => (
                  <button
                    key={page}
                    onClick={() => setCurrentPage(page)}
                    className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      currentPage === page
                        ? "bg-blue-600 text-white"
                        : "bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {page}
                  </button>
                )
              )}
              <button
                onClick={() =>
                  setCurrentPage(Math.min(totalPages, currentPage + 1))
                }
                disabled={currentPage === totalPages}
                className="px-3 py-2 rounded-lg bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
              >
                下一页 →
              </button>
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              第 {currentPage} 页，共 {totalPages} 页
            </p>
          </div>
        )}
      </div>

      {/* Toast 通知 */}
      <div className="fixed bottom-4 right-4 space-y-2 z-50">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`animate-in fade-in slide-in-from-right-4 duration-300 px-4 py-3 rounded-lg text-white text-sm font-medium shadow-lg ${
              toast.type === "success" ? "bg-green-600" : "bg-red-600"
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}

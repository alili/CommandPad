import React from "react";
import {
  Activity,
  Bell,
  BellOff,
  FolderGit2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Sun,
  Terminal,
  Trash2,
} from "lucide-react";
import type { Project, RunInstanceInfo } from "../types";

export type ActiveNav =
  | { type: "dashboard" }
  | { type: "custom" }
  | { type: "project"; projectId: string };

interface SidebarProps {
  activeNav: ActiveNav;
  onSelectNav: (nav: ActiveNav) => void;
  projects: Project[];
  customCount: number;
  runs: RunInstanceInfo[];
  onImportProject: () => void;
  onRefreshProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onNewCommand: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  notifyOnFinish: boolean;
  onToggleNotify: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeNav,
  onSelectNav,
  projects,
  customCount,
  runs,
  onImportProject,
  onRefreshProject,
  onDeleteProject,
  onNewCommand,
  theme,
  onToggleTheme,
  notifyOnFinish,
  onToggleNotify,
  collapsed,
  onToggleCollapse,
}) => {
  const runningCount = runs.filter((r) => r.status === "running").length;

  const isProjectRunning = (projectId: string) =>
    runs.some((r) => r.status === "running" && r.projectId === projectId);

  return (
    <aside
      className={`${
        collapsed ? "w-12" : "w-[216px]"
      } shrink-0 h-full flex flex-col border-r border-[var(--cp-border-default)] bg-[var(--cp-bg-sidebar)] select-none transition-[width] duration-150 overflow-hidden`}
    >
      {/* 紧凑品牌头 */}
      <div
        className={`h-11 flex items-center border-b border-[var(--cp-border-subtle)] ${
          collapsed ? "px-1.5 justify-center" : "px-3 justify-between gap-2"
        }`}
      >
        {!collapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 shrink-0 rounded-md bg-[var(--cp-accent)] text-white flex items-center justify-center font-mono text-[11px] font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
              &gt;_
            </div>
            <span className="text-[13px] font-semibold text-[var(--cp-text-primary)] tracking-tight whitespace-nowrap truncate">
              CommandPad
            </span>
          </div>
        )}
        <button
          onClick={onToggleCollapse}
          title={collapsed ? "展开侧边栏" : "收起侧边栏"}
          className="p-1.5 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-bg-subtle)] transition-colors shrink-0"
        >
          {collapsed ? (
            <PanelLeftOpen className="w-3.5 h-3.5" />
          ) : (
            <PanelLeftClose className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* 主导航 */}
      <div className={`${collapsed ? "px-1.5" : "px-2"} pt-2.5 space-y-0.5`}>
        <button
          onClick={() => onSelectNav({ type: "dashboard" })}
          title="运行看板"
          className={`w-full flex items-center ${
            collapsed ? "justify-center px-1.5" : "justify-between px-2.5"
          } py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap relative ${
            activeNav.type === "dashboard"
              ? "bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] shadow-[inset_0_0_0_1px_var(--cp-accent-border)]"
              : "text-[var(--cp-text-secondary)] hover:bg-[var(--cp-bg-subtle)] hover:text-[var(--cp-text-primary)]"
          }`}
        >
          {activeNav.type === "dashboard" && !collapsed && (
            <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[var(--cp-accent)]" />
          )}
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Activity className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>运行看板</span>}
          </span>
          {!collapsed && runningCount > 0 && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold tabular-nums bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 whitespace-nowrap shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {runningCount}
            </span>
          )}
          {collapsed && runningCount > 0 && (
            <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          )}
        </button>

        <button
          onClick={() => onSelectNav({ type: "custom" })}
          title="自定义指令"
          className={`w-full flex items-center ${
            collapsed ? "justify-center px-1.5" : "justify-between px-2.5"
          } py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap relative ${
            activeNav.type === "custom"
              ? "bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] shadow-[inset_0_0_0_1px_var(--cp-accent-border)]"
              : "text-[var(--cp-text-secondary)] hover:bg-[var(--cp-bg-subtle)] hover:text-[var(--cp-text-primary)]"
          }`}
        >
          {activeNav.type === "custom" && !collapsed && (
            <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[var(--cp-accent)]" />
          )}
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Terminal className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>自定义指令</span>}
          </span>
          {!collapsed && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums bg-[var(--cp-bg-subtle)] text-[var(--cp-text-muted)] whitespace-nowrap shrink-0">
              {customCount}
            </span>
          )}
        </button>
      </div>

      {/* 项目工作区 */}
      {collapsed ? (
        <div className="mt-3 px-1.5 flex justify-center">
          <button
            onClick={onImportProject}
            title="导入项目文件夹"
            className="p-1.5 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-accent-text)] hover:bg-[var(--cp-accent-soft)] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="mt-4 px-3 flex items-center justify-between gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--cp-text-muted)] whitespace-nowrap truncate">
            项目 (package.json)
          </span>
          <button
            onClick={onImportProject}
            title="导入项目文件夹"
            className="p-1 rounded-md text-[var(--cp-text-muted)] hover:text-[var(--cp-accent-text)] hover:bg-[var(--cp-accent-soft)] transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className={`flex-1 overflow-y-auto ${collapsed ? "px-1.5" : "px-2"} py-1.5 space-y-0.5`}>
        {projects.length === 0 ? (
          !collapsed && (
            <div className="mx-1 px-2.5 py-4 rounded-lg border border-dashed border-[var(--cp-border-default)] bg-[var(--cp-bg-elevated)]/60 text-center">
              <p className="text-[11px] text-[var(--cp-text-muted)] mb-1.5">
                暂无导入项目
              </p>
              <button
                onClick={onImportProject}
                className="text-[11px] font-medium text-[var(--cp-accent-text)] hover:underline whitespace-nowrap"
              >
                + 选择文件夹
              </button>
            </div>
          )
        ) : (
          projects.map((proj) => {
            const isSelected =
              activeNav.type === "project" && activeNav.projectId === proj.id;
            const running = isProjectRunning(proj.id);
            return (
              <div
                key={proj.id}
                title={proj.name}
                onClick={() => onSelectNav({ type: "project", projectId: proj.id })}
                className={`group flex items-center ${
                  collapsed ? "justify-center px-1.5" : "justify-between px-2.5"
                } py-1.5 rounded-md text-xs cursor-pointer transition-colors relative ${
                  isSelected
                    ? "bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] shadow-[inset_0_0_0_1px_var(--cp-accent-border)]"
                    : "text-[var(--cp-text-secondary)] hover:bg-[var(--cp-bg-subtle)] hover:text-[var(--cp-text-primary)]"
                }`}
              >
                {isSelected && !collapsed && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[var(--cp-accent)]" />
                )}
                {collapsed ? (
                  <>
                    <FolderGit2 className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    {running && (
                      <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderGit2 className="w-3.5 h-3.5 shrink-0 opacity-85" />
                      <span className="truncate font-medium">{proj.name}</span>
                      {running && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <span className="text-[10px] text-[var(--cp-text-muted)] font-mono tabular-nums group-hover:hidden">
                        {proj.scripts.length}
                      </span>
                      <div className="hidden group-hover:flex items-center gap-0.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onRefreshProject(proj.id);
                          }}
                          title="重新解析 package.json"
                          className="p-0.5 rounded hover:bg-[var(--cp-bg-elevated)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]"
                        >
                          <RefreshCw className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteProject(proj.id);
                          }}
                          title="移除项目"
                          className="p-0.5 rounded hover:bg-rose-500/15 text-[var(--cp-text-muted)] hover:text-rose-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 底部工具区 */}
      <div
        className={`p-2.5 border-t border-[var(--cp-border-subtle)] flex ${
          collapsed ? "flex-col items-center gap-1.5" : "items-center gap-1.5"
        }`}
      >
        <button
          onClick={onNewCommand}
          title="新建指令"
          className={`${
            collapsed ? "w-full p-1.5" : "flex-1 px-2.5 py-1.5"
          } flex items-center justify-center gap-1.5 rounded-md bg-[var(--cp-accent)] hover:bg-[var(--cp-accent-hover)] text-white text-xs font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors whitespace-nowrap`}
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          {!collapsed && <span>新建指令</span>}
        </button>
        <button
          onClick={onToggleNotify}
          title={
            notifyOnFinish
              ? "运行结束全局通知：已开启（点击关闭）"
              : "运行结束全局通知：已关闭（点击开启）"
          }
          className={`${
            collapsed ? "w-full flex items-center justify-center" : ""
          } p-1.5 rounded-md border transition-colors shrink-0 ${
            notifyOnFinish
              ? "border-[var(--cp-accent-border)] bg-[var(--cp-accent-soft)] text-[var(--cp-accent-text)] hover:bg-[var(--cp-accent-soft-hover)]"
              : "border-[var(--cp-border-default)] bg-[var(--cp-bg-surface)] text-[var(--cp-text-muted)] hover:bg-[var(--cp-bg-subtle)] hover:text-[var(--cp-text-primary)]"
          }`}
        >
          {notifyOnFinish ? (
            <Bell className="w-3.5 h-3.5" />
          ) : (
            <BellOff className="w-3.5 h-3.5" />
          )}
        </button>
        <button
          onClick={onToggleTheme}
          title={theme === "dark" ? "切换浅色模式" : "切换深色模式"}
          className={`${
            collapsed ? "w-full flex items-center justify-center" : ""
          } p-1.5 rounded-md border border-[var(--cp-border-default)] bg-[var(--cp-bg-surface)] text-[var(--cp-text-secondary)] hover:bg-[var(--cp-bg-subtle)] hover:text-[var(--cp-text-primary)] transition-colors shrink-0`}
        >
          {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </div>
    </aside>
  );
};

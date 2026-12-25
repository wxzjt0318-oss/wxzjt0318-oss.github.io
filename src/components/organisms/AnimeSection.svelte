<script lang="ts">
/**
 * 番剧页主体（有机体）：页头 + 状态筛选 chips + 实时搜索 + 双布局（grid/list）+ 分页。
 * 数据由页面层经 utils/anime-data.getAnimeList() 构建期取得后以 props 传入；
 * 筛选状态与搜索同步 URL（?status= / ?q=），与友链/动态/相册页同一交互语言。
 *
 * 布局形态：番剧页独立偏好（localStorage `shirone:anime-layout-mode`，默认 grid 海报网格），
 * 不与博客文章列表偏好耦合；工具栏提供快速切换按钮，切类后逐卡 FLIP 平移。
 */
import ToggleButton from "@components/atoms/action/ToggleButton.svelte";
import Card from "@components/atoms/display/Card.svelte";
import Icon from "@components/atoms/display/Icon.svelte";
import TextField from "@components/atoms/input/TextField.svelte";
import AnimeCard from "@components/molecules/AnimeCard.svelte";
import ListPagination from "@components/molecules/ListPagination.svelte";
import PageHeader from "@components/molecules/PageHeader.svelte";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import { ANIME_STATUS_META } from "@utils/anime/status";
import { createListHistory } from "@utils/list-history";
import { flipFromRect } from "@utils/motion";
import { normalizePage, normalizePageSize } from "@utils/pagination";
import { sortByUpdatedAtDesc } from "@utils/updated-sort";
import { onMount } from "svelte";
import type { AnimeItem } from "../../data/anime";

export type AnimeLayoutMode = "grid" | "list";

/** 统计条数据（页面层构建期计算；null 不渲染） */
export type AnimeStats = {
	total: number;
	avgRating: string;
	lastUpdated?: string;
};

let {
	animes = [] as AnimeItem[],
	stats = null as AnimeStats | null,
	title = i18n(I18nKey.anime),
	subtitle = i18n(I18nKey.animeBanner),
	pageSize = 12,
}: {
	animes?: AnimeItem[];
	stats?: AnimeStats | null;
	title?: string;
	subtitle?: string;
	pageSize?: number;
} = $props();

const ANIME_LAYOUT_KEY = "shirone:anime-layout-mode";

let query = $state("");
let selectedStatus = $state("");
let page = $state(1);
let mounted = $state(false);
let toolsEl = $state<HTMLElement | null>(null);

let listMode = $state<AnimeLayoutMode>("grid");
let listEl = $state<HTMLElement | null>(null);

const LIST_MODE_CLASS: Record<AnimeLayoutMode, string> = {
	grid: "anime-list--grid",
	list: "anime-list--list",
};

/** 各状态条目数（chips 计数展示） */
const statusCounts = $derived.by(() => {
	const counts = new Map<string, number>();
	for (const anime of animes) {
		counts.set(anime.status, (counts.get(anime.status) ?? 0) + 1);
	}
	return counts;
});

/**
 * 状态计数徽章配色：与游戏页 filter-tag 的计数徽章同一套色板。
 * 设计 token 没有五种可区分的状态色，这里保留各状态的色相；用 700 色阶是为了让白色小字达到 WCAG AA 4.5:1。
 */
const ANIME_STATUS_BADGE: Record<string, string> = {
	watching: "bg-green-700",
	planned: "bg-amber-700",
	completed: "bg-blue-700",
	onHold: "bg-purple-700",
	dropped: "bg-red-700",
};

/** 状态筛选按钮：只列数据中出现的状态，标签附条目数（按钮样式对齐游戏页 filter-tag） */
const statusFilters = $derived(
	Array.from(new Set(animes.map((anime) => anime.status))).map((status) => ({
		value: status,
		label: i18n(ANIME_STATUS_META[status].key),
		count: statusCounts.get(status) ?? 0,
		badge: ANIME_STATUS_BADGE[status] ?? "bg-[var(--primary)]",
	})),
);

/**
 * 列表顺序：恒定按「最近修改数据的时间」倒序（Bangumi updated_at，最近更新排最前）。
 * 所有筛选按钮（含「全部」）与搜索都只是过滤子集，不改变这条排序，因此任一按钮
 * 触发的展示顺序都一致、无遗漏、无错序。时间相同/缺失时保持入参（页面层已排序）顺序。
 */
const filtered = $derived.by(() => {
	const normalizedQuery = query.trim().toLowerCase();
	const matched = animes.filter((anime) => {
		if (selectedStatus && anime.status !== selectedStatus) return false;
		if (!normalizedQuery) return true;
		return [
			anime.title,
			anime.description ?? "",
			anime.studio ?? "",
			anime.year,
			...anime.genres,
		].some((val) => val.toLowerCase().includes(normalizedQuery));
	});
	return sortByUpdatedAtDesc(matched, (anime) => anime.updatedAt);
});

const size = $derived(normalizePageSize(pageSize));
const totalPages = $derived(Math.ceil(filtered.length / size));
const currentPage = $derived(normalizePage(page, totalPages));
const visibleItems = $derived(
	filtered.slice((currentPage - 1) * size, currentPage * size),
);

function countLabel(count: number) {
	return `${count} ${i18n(I18nKey.animeCounts)}`;
}

const listHistory = createListHistory({
	read: (params) => {
		query = params.get("q") || "";
		selectedStatus = params.get("status") || "";
		page = normalizePage(params.get("page"), totalPages);
	},
	write: (params) => {
		for (const key of ["q", "status", "page"]) params.delete(key);
		if (query.trim()) params.set("q", query.trim());
		if (selectedStatus) params.set("status", selectedStatus);
		if (currentPage > 1) params.set("page", String(currentPage));
	},
	element: () => toolsEl,
});
function setQuery(value: string) {
	query = value;
	page = 1;
	listHistory.replace();
}
function setFilter(value: string) {
	selectedStatus = value;
	page = 1;
	listHistory.replace();
}
function changePage(value: number) {
	const next = normalizePage(value, totalPages);
	if (next === currentPage) return;
	page = next;
	listHistory.push();
	listHistory.scroll();
}

/** 单选筛选：重复点击当前项保持选中（与游戏页一致），切换时回到第 1 页并同步 URL */
function selectStatus(value: string) {
	if (selectedStatus === value) return;
	setFilter(value);
}

function readStoredLayoutMode(): AnimeLayoutMode {
	try {
		const stored = localStorage.getItem(ANIME_LAYOUT_KEY);
		if (stored === "list" || stored === "grid") return stored;
	} catch {
		/* Ignore local storage access failure */
	}
	return "grid";
}

function switchLayoutMode(mode: AnimeLayoutMode) {
	if (mode === listMode) return;
	const cards = Array.from(
		listEl?.querySelectorAll<HTMLElement>(".anime-card") ?? [],
	);
	const before = cards.map((card) => card.getBoundingClientRect());
	listMode = mode;
	try {
		localStorage.setItem(ANIME_LAYOUT_KEY, mode);
	} catch {
		/* Ignore local storage access failure */
	}
	requestAnimationFrame(() => {
		cards.forEach((card, index) => {
			flipFromRect(card, before[index], 400);
		});
	});
}

onMount(() => {
	mounted = true;
	listMode = readStoredLayoutMode();
	const disconnect = listHistory.connect();
	listHistory.replace();
	return disconnect;
});
</script>

<Card color="var(--card-bg)" radius="l" class="anime-section px-8 py-6">
	<PageHeader
		icon="material-symbols:live-tv-outline-rounded"
		{title}
		{subtitle}
	/>

	{#if stats}
		<div class="anime-section__stats grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
			<div
				class="relative overflow-hidden rounded-[var(--radius-large)] p-4 border border-indigo-500/20 dark:border-indigo-400/20 bg-gradient-to-br from-indigo-500/20 via-indigo-400/10 to-transparent shadow-sm hover:shadow-lg transition-shadow duration-300"
			>
				<div class="text-xs text-indigo-700/80 dark:text-indigo-200/70 mb-1">
					{i18n(I18nKey.animeStatsTotal)}
				</div>
				<div class="text-2xl font-bold text-indigo-700 dark:text-indigo-200">
					{stats.total}
				</div>
			</div>
			<div
				class="relative overflow-hidden rounded-[var(--radius-large)] p-4 border border-amber-500/20 dark:border-amber-400/20 bg-gradient-to-br from-amber-500/20 via-rose-400/10 to-transparent shadow-sm hover:shadow-lg transition-shadow duration-300"
			>
				<div class="text-xs text-amber-700/80 dark:text-amber-200/70 mb-1">
					{i18n(I18nKey.animeStatsAvgRating)}
				</div>
				<div class="text-2xl font-bold text-amber-700 dark:text-amber-200">
					{stats.avgRating}
				</div>
			</div>
			{#if stats.lastUpdated}
				<div
					class="relative overflow-hidden rounded-[var(--radius-large)] p-4 border border-emerald-500/20 dark:border-emerald-400/20 bg-gradient-to-br from-emerald-500/20 via-teal-400/10 to-transparent shadow-sm hover:shadow-lg transition-shadow duration-300"
				>
					<div class="text-xs text-emerald-700/80 dark:text-emerald-200/70 mb-1">
						{i18n(I18nKey.animeStatsLastUpdated)}
					</div>
					<div class="text-sm font-medium text-emerald-700 dark:text-emerald-200">
						{stats.lastUpdated}
					</div>
				</div>
			{/if}
		</div>
	{/if}

	{#if animes.length > 0}
		<div class="anime-section__tools" bind:this={toolsEl} tabindex="-1">
			<div class="anime-section__search-row">
				<div class="anime-section__search">
					<TextField
						type="search"
						bind:value={() => query, setQuery}
						placeholder={i18n(I18nKey.search)}
						label={i18n(I18nKey.search)}
						hideLabel
						variant="outlined"
						class="anime-search-field"
					>
						<Icon slot="leading" icon="material-symbols:search-rounded" aria-hidden="true" />
						<span slot="trailing" class="anime-section__search-trailing">
							{#if query}
								<button
									type="button"
									class="anime-section__search-clear m3-state-layer"
									aria-label={i18n(I18nKey.clear)}
									onclick={() => setQuery("")}
								>
									<Icon icon="material-symbols:close-rounded" aria-hidden="true" />
								</button>
							{/if}
						</span>
					</TextField>
				</div>

				<div class="anime-section__layout-switch" role="group" aria-label={i18n(I18nKey.layoutMode)}>
					<ToggleButton
						controlled
						checked={listMode === "grid"}
						ariaLabel={i18n(I18nKey.layoutGrid)}
						class="anime-section__layout-btn anime-section__layout-btn--first"
						onclick={() => switchLayoutMode("grid")}
					>
						<Icon icon="material-symbols:grid-view-rounded" aria-hidden="true" />
					</ToggleButton>
					<ToggleButton
						controlled
						checked={listMode === "list"}
						ariaLabel={i18n(I18nKey.layoutList)}
						class="anime-section__layout-btn anime-section__layout-btn--last"
						onclick={() => switchLayoutMode("list")}
					>
						<Icon icon="material-symbols:view-list-rounded" aria-hidden="true" />
					</ToggleButton>
				</div>
			</div>

			<div class="anime-section__filter-row">
				<div class="anime-section__chips">
					<button
						type="button"
						class="anime-filter-tag"
						class:anime-filter-tag--active={selectedStatus === ""}
						aria-pressed={selectedStatus === ""}
						onclick={() => selectStatus("")}
					>
						{i18n(I18nKey.animeFilterAll)}
						<span class="anime-filter-tag__count bg-[var(--primary)] text-[var(--on-primary)]">
							({animes.length})
						</span>
					</button>
					{#each statusFilters as item (item.value)}
						<button
							type="button"
							class="anime-filter-tag"
							class:anime-filter-tag--active={selectedStatus === item.value}
							aria-pressed={selectedStatus === item.value}
							onclick={() => selectStatus(item.value)}
						>
							{item.label}
							<span class="anime-filter-tag__count {item.badge} text-white">
								({item.count})
							</span>
						</button>
					{/each}
				</div>

				{#if filtered.length > 0}
					<p class="anime-section__count" aria-live="polite">{countLabel(filtered.length)}</p>
				{/if}
			</div>
		</div>
	{/if}

	{#if visibleItems.length > 0}
		{#key JSON.stringify([query, selectedStatus, currentPage])}
			<div class="anime-list {LIST_MODE_CLASS[listMode]}" bind:this={listEl}>
				{#each visibleItems as anime, i (anime.title)}
					<AnimeCard {anime} delay={Math.min(i, 3) * 25} />
				{/each}
			</div>
		{/key}
		{#if !mounted && filtered.length > size}
			<noscript>
				<div class="anime-list anime-list--grid">
					{#each filtered.slice(size) as anime (anime.title)}
						<AnimeCard {anime} />
					{/each}
				</div>
			</noscript>
		{/if}
	{:else}
		<div class="anime-section__empty">
			<span class="anime-section__empty-icon" aria-hidden="true">
				{#if animes.length === 0}
					<Icon icon="material-symbols:tv-off-outline-rounded" aria-hidden="true" />
				{:else}
					<Icon icon="material-symbols:search-off-outline-rounded" aria-hidden="true" />
				{/if}
			</span>
			<span>{animes.length === 0 ? i18n(I18nKey.animeSyncEmpty) : i18n(I18nKey.animeNoResults)}</span>
		</div>
	{/if}
	{#if totalPages > 1}
		<div class="anime-section__pagination">
			<ListPagination {currentPage} {totalPages} onpagechange={changePage} />
		</div>
	{/if}
</Card>

<style lang="stylus">
@import "../../styles/breakpoints.styl"

:global(.anime-section.m3-card)
	@media (max-width: bp-sm - 1px)
		padding: var(--m3e-space-4) var(--m3e-space-3)

.anime-section
	/* 统计条：总数 / 平均评分 / 数据更新时间（气泡样式与 games 页统计条一致，见页面层 Tailwind 类） */
	&__stats
		display: grid

	&__tools
		display: flex
		flex-direction: column
		gap: var(--m3e-space-3)
		padding-bottom: var(--m3e-space-5)
		border-bottom: 1px solid var(--outline-variant)
		outline: none

	&__search-row
		display: flex
		align-items: center
		gap: var(--m3e-space-3)
		width: 100%

	&__search
		flex: 1
		min-width: 0
		max-width: 32rem

		:global(.anime-search-field)
			width: 100%
			border-radius: var(--shape-corner-l)

		:global(.anime-search-field input[type="search"]::-webkit-search-cancel-button)
			-webkit-appearance: none
			appearance: none

	&__search-trailing
		display: flex
		align-items: center
		&:empty
			display: none

	&__search-clear
		display: inline-flex
		flex-shrink: 0
		align-items: center
		justify-content: center
		width: 2rem
		height: 2rem
		margin-right: -0.5rem
		padding: 0
		border: none
		background: transparent
		color: var(--on-surface-variant)
		cursor: pointer
		border-radius: var(--shape-corner-full)
		> :global(svg)
			width: 1.25rem
			height: 1.25rem

	&__filter-row
		display: flex
		flex-wrap: wrap
		align-items: center
		justify-content: space-between
		gap: var(--m3e-space-3)
		width: 100%

	&__chips
		flex: 1
		min-width: 0
		display: flex
		flex-wrap: wrap
		gap: 0.5rem
		overflow-x: auto
		scrollbar-width: none
		&::-webkit-scrollbar
			display: none

	&__count
		margin: 0
		margin-inline-start: auto
		color: var(--on-surface-variant)
		font: var(--m3e-type-body-small)
		white-space: nowrap

	&__layout-switch
		display: inline-flex
		flex-shrink: 0
		align-items: center
		gap: 2px

		:global(.anime-section__layout-btn)
			width: 2.75rem
			min-height: 2.75rem
			padding: 0
			border-radius: var(--shape-corner-full)
			background: var(--surface-container-highest)
			color: var(--on-surface-variant)

		:global(.anime-section__layout-btn.m3-toggle-button--checked)
			background: var(--primary)
			color: var(--on-primary)

		:global(.anime-section__layout-btn--first:not(.m3-toggle-button--checked))
			border-radius: var(--shape-corner-full) var(--shape-corner-m) var(--shape-corner-m) var(--shape-corner-full)

		:global(.anime-section__layout-btn--last:not(.m3-toggle-button--checked))
			border-radius: var(--shape-corner-m) var(--shape-corner-full) var(--shape-corner-full) var(--shape-corner-m)

	&__pagination
		margin-top: var(--m3e-space-6)
		min-height: 3rem

	&__empty
		display: flex
		flex-direction: column
		align-items: center
		justify-content: center
		gap: var(--m3e-space-4)
		min-height: 12rem
		padding-top: var(--m3e-space-6)
		color: var(--on-surface-variant)
		font: var(--m3e-type-body-large)

	&__empty-icon
		display: inline-flex
		align-items: center
		justify-content: center
		width: 4.5rem
		height: 4.5rem
		border-radius: var(--shape-corner-xl)
		background: var(--surface-container-high)
		color: var(--on-surface-variant)
		> :global(svg)
			width: 2.25rem
			height: 2.25rem

.anime-list--grid, .anime-list--list
	padding-top: var(--m3e-space-5)
	gap: var(--m3e-space-4)

	@media (max-width: bp-sm - 1px)
		gap: var(--m3e-space-3)


/* 状态筛选按钮：对齐游戏页 .filter-tag（实心选中态 + 彩色计数徽章）。
   必须写成样式块顶层的单类/复合类选择器：Svelte 会把后代组合选择器误判为 unused 并剔除。 */
.anime-filter-tag
	display: flex
	align-items: center
	padding: 0.5rem 1rem
	border: 1px solid var(--line-divider)
	border-radius: var(--radius-large)
	background: var(--btn-regular-bg)
	color: var(--btn-content)
	font: var(--m3e-type-label-large)
	white-space: nowrap
	cursor: pointer
	transition:
		background var(--m3e-duration-short) var(--m3e-easing-standard),
		border-color var(--m3e-duration-short) var(--m3e-easing-standard),
		transform var(--m3e-duration-short) var(--m3e-easing-standard)

	&:hover
		background: var(--btn-hover-bg)
		border-color: var(--primary)
		transform: translateY(-1px)

/* 置于 :hover 之后：同特异度下后者生效，选中态不被 hover 背景覆盖 */
.anime-filter-tag.anime-filter-tag--active
	background: var(--primary)
	border-color: var(--primary)
	color: var(--on-primary)

.anime-filter-tag__count
	margin-left: 0.25rem
	padding: 0 0.5rem
	border-radius: var(--shape-corner-full)
	font-size: 0.75rem
	line-height: 1.25rem

/* 海报网格（grid）：手机 2 列、平板 3 列、电脑端精准 4 列，紧凑美观 */
.anime-list--grid
	display: grid
	grid-template-columns: repeat(2, minmax(0, 1fr))

	@media (min-width: bp-sm)
		grid-template-columns: repeat(3, minmax(0, 1fr))

	@media (min-width: bp-lg)
		grid-template-columns: repeat(4, minmax(0, 1fr))

.anime-list--list
	display: grid
	grid-template-columns: 1fr

	@media (min-width: 88rem)
		grid-template-columns: repeat(2, minmax(0, 1fr))

	:global(.anime-card)
		flex-direction: row
		border-radius: var(--shape-corner-l)

	:global(.anime-card__cover)
		width: 8.5rem
		flex-shrink: 0
		border-radius: var(--shape-corner-m)
		margin: var(--m3e-space-2) 0 var(--m3e-space-2) var(--m3e-space-2)

		@media (min-width: 48rem)
			width: 11rem

	:global(.anime-card__body)
		flex: 1
		min-width: 0
		padding: var(--m3e-space-4)
		justify-content: space-between

	:global(.anime-card__desc)
		-webkit-line-clamp: 3
</style>

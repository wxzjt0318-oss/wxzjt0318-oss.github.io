function coverPath(valley: number): string {
	const step = Math.PI / 12;
	const handle = (4 / 3) * Math.tan(step / 4);
	function point(i: number, direction = 0): string {
		const angle = i * step;
		const radius = i % 2 ? valley : 0.5;
		const x = radius * Math.cos(angle);
		const y = radius * Math.sin(angle);
		return `${(0.5 + x - direction * handle * y).toFixed(4)} ${(0.5 + y + direction * handle * x).toFixed(4)}`;
	}
	let path = `M${point(0)}`;
	for (let i = 0; i < 24; i++) {
		path += `C${point(i, 1)} ${point(i + 1, -1)} ${point(i + 1)}`;
	}
	return `${path}Z`;
}

export const musicSidebarStylus: string = `
.music-player
	min-width: 0
	display: flex
	flex-direction: column
	gap: var(--m3e-space-1)
	color: var(--on-surface)

	&__track
		display: grid
		grid-template-columns: 3.25rem minmax(0, 1fr)
		align-items: center
		gap: var(--m3e-space-1) var(--m3e-space-3)
		min-width: 0

	&__cover
		position: relative
		width: 3.25rem
		height: 3.25rem
		display: grid
		place-items: center
		overflow: hidden
		background: var(--secondary-container)
		color: var(--on-secondary-container)

		> svg
			width: 1.5rem
			height: 1.5rem

		img
			width: 100%
			height: 100%
			object-fit: cover

	&__clip
		position: absolute

		path, rect
			transform-origin: 0.5px 0.5px
			transition-duration: var(--m3e-duration-long)
			transition-timing-function: var(--m3e-easing-standard)

		path
			d: unquote('path("${coverPath(0.5)}")')
			transition-property: d
			animation: music-cookie-spin 30s linear infinite paused

		rect
			transition-property: rx, x, y, width, height
			animation: music-square-sway 8s cubic-bezier(0.37, 0, 0.63, 1) -2s infinite paused

		&--playing path
			d: unquote('path("${coverPath(0.451)}")')
			animation-play-state: running

		&--playing rect
			x: 0.05px
			y: 0.05px
			width: 0.9px
			height: 0.9px
			rx: 0.16px
			animation-play-state: running

	&__metadata
		min-width: 0
		display: flex
		flex-direction: column
		gap: var(--m3e-space-1)

		strong,
		span
			overflow: hidden
			text-overflow: ellipsis
			white-space: nowrap

		strong
			font: var(--m3e-type-title-medium)

		span
			font: var(--m3e-type-body-small)
			color: var(--on-surface-variant)

	&__submeta
		grid-column: 1 / -1
		display: flex
		justify-content: space-between
		align-items: center

	&__time-display
		display: inline-flex
		align-items: center
		gap: 0.25rem
		flex: 0 0 auto
		font: var(--m3e-type-label-small)
		font-variant-numeric: tabular-nums
		color: var(--on-surface-variant)

	&__time-separator
		opacity: 0.5

	&__volume-inline
		display: flex
		align-items: center
		gap: 0.375rem
		flex: 1 1 auto
		min-width: 0
		justify-content: flex-end

		.m3-icon-button
			position: relative
			flex: 0 0 auto
			width: 1.25rem
			height: 1.25rem
			padding: 0
			color: var(--on-surface-variant)

			/* 仅向左/上/下扩热区，避免遮挡右侧音量滑杆 */
			&::after
				content: ""
				position: absolute
				inset: -0.5rem 0 -0.5rem -0.5rem
				z-index: 1

			&:hover
				color: var(--primary)

			&__icon
				font-size: 1rem

	&__volume-slider-wrap
		position: relative
		flex: 1 1 auto
		min-width: 3rem
		max-width: 7rem
		height: 1.25rem
		display: flex
		align-items: center
		touch-action: none

		&:focus-within
			.music-player__volume-track
				box-shadow: 0 0 0 2px var(--primary)

	&__volume-track
		position: absolute
		left: 0
		right: 0
		top: 50%
		transform: translateY(-50%)
		height: 0.3125rem
		border-radius: var(--shape-corner-full)
		background: var(--outline-variant)
		overflow: hidden
		pointer-events: none

	&__volume-fill
		display: block
		height: 100%
		border-radius: var(--shape-corner-full)
		background: var(--primary)
		transition: width var(--m3e-duration-short) var(--m3e-easing-standard)

	&__volume-slider
		appearance: none
		-webkit-appearance: none
		position: absolute
		inset: 0
		z-index: 2
		width: 100%
		height: 100%
		margin: 0
		padding: 0
		border: none
		background: transparent
		opacity: 0
		cursor: pointer

		&::-webkit-slider-runnable-track
			appearance: none
			-webkit-appearance: none
			height: 100%
			background: transparent
			border: none

		&::-webkit-slider-thumb
			appearance: none
			-webkit-appearance: none
			width: 1.25rem
			height: 1.25rem
			background: transparent
			border: none
			box-shadow: none

		&::-moz-range-track
			height: 100%
			background: transparent
			border: none

		&::-moz-range-thumb
			width: 1.25rem
			height: 1.25rem
			background: transparent
			border: none
			box-shadow: none

		&:disabled
			cursor: default

	&__playlist-item time
		font: var(--m3e-type-label-small)
		font-variant-numeric: tabular-nums
		color: var(--on-surface-variant)

	&__progress
		display: flex
		flex-direction: column
		gap: var(--m3e-space-1)

	&__progress-control
		position: relative
		width: 100%
		height: 2rem
		display: flex
		align-items: center
		touch-action: pan-y

		.m3-progress
			position: relative
			z-index: 0
			width: 100%
			max-width: none
			pointer-events: none

		.m3-progress--wavy
			height: 10px
			overflow: visible

			.m3-progress__wavy-track,
			.m3-progress__wavy-active,
			.m3-progress__wavy-wave
				width: 100%

		input
			appearance: none
			-webkit-appearance: none
			position: absolute
			inset: 0
			z-index: 2
			width: 100%
			height: 100%
			margin: 0
			padding: 0
			border: none
			background: transparent !important
			opacity: 0
			cursor: pointer
			accent-color: transparent

			&::-webkit-slider-runnable-track
				appearance: none
				-webkit-appearance: none
				background: transparent !important
				border: none
				height: 100%

			&::-webkit-slider-thumb
				appearance: none
				-webkit-appearance: none
				opacity: 0
				width: 1.25rem
				height: 1.25rem
				background: transparent !important
				border: none
				box-shadow: none

			&::-moz-range-track
				background: transparent !important
				border: none
				height: 100%

			&::-moz-range-thumb
				opacity: 0
				width: 1.25rem
				height: 1.25rem
				background: transparent !important
				border: none
				box-shadow: none

			&:disabled
				cursor: default

		&:has(input:focus-visible)
			outline: 2px solid var(--primary)
			outline-offset: 2px
			border-radius: var(--shape-corner-s)

	&__controls
		display: flex
		justify-content: space-between
		align-items: center
		padding: 0 0.25rem

		.m3-icon-button
			color: var(--on-surface-variant)

			&:hover:not(:disabled)
				color: var(--primary)

			&--filled
				color: var(--on-primary)

				&:hover:not(:disabled)
					color: var(--on-primary)

	&__playlist-panel
		overflow: hidden

	&__playlist
		list-style: none
		max-height: 12rem
		display: flex
		flex-direction: column
		gap: var(--m3e-space-1)
		margin: 0
		padding: 0.25rem 0 0
		overflow-y: auto
		overscroll-behavior: contain
		scrollbar-width: none
		&::-webkit-scrollbar
			display: none

	&__playlist-item
		width: 100%
		min-height: 3rem
		display: grid
		grid-template-columns: 1.5rem minmax(0, 1fr) auto
		align-items: center
		gap: 0.5rem
		padding: 0.375rem 0.5rem
		border: none
		border-radius: var(--shape-corner-s)
		background: transparent
		color: var(--on-surface)
		text-align: left
		cursor: pointer
		--m3e-state-color: var(--on-surface)

		&--current
			background: var(--secondary-container)
			color: var(--on-secondary-container)
			--m3e-state-color: var(--on-secondary-container)

	&__playlist-index
		display: grid
		place-items: center
		font: var(--m3e-type-label-medium)
		font-variant-numeric: tabular-nums
		text-align: center

		> svg
			width: 1.125rem
			height: 1.125rem

	&__playlist-copy
		min-width: 0
		display: flex
		flex-direction: column

		strong,
		span
			overflow: hidden
			text-overflow: ellipsis
			white-space: nowrap

		strong
			font: var(--m3e-type-body-medium)

		span
			font: var(--m3e-type-body-small)
			opacity: 0.75

	&__empty,
	&__error
		margin: 0
		padding: 0.75rem
		border-radius: var(--shape-corner-s)
		font: var(--m3e-type-body-medium)

	&__empty
		background: var(--surface-container)
		color: var(--on-surface-variant)
		text-align: center

	&__error
		background: var(--error-container)
		color: var(--on-error-container)

@media (pointer: coarse)
	.music-player
		/* 保留本站紧凑触屏间距及透明音量滑轨。 */
		gap: 0.5rem

		&__volume-slider-wrap
			height: 1.75rem

		&__progress-control
			height: 3rem

		&__controls
			max-width: 22rem
			width: 100%
			margin: 0 auto
			.m3-icon-button
				min-width: 3rem
				min-height: 3rem

@keyframes music-square-sway
	0%, 100%
		transform: rotate(-10deg)
	50%
		transform: rotate(10deg)

@keyframes music-cookie-spin
	to
		transform: rotate(1turn)

html.motion-reduced .music-player__clip :is(path, rect)
	animation: none
	transition: none

@media (prefers-reduced-motion: reduce)
	.music-player__clip :is(path, rect)
		animation: none
		transition: none
`;

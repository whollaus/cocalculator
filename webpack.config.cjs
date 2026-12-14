const path = require('path')
const MiniCssExtractPlugin = require('mini-css-extract-plugin')
const webpackConfig = require('@nextcloud/webpack-vue-config')

webpackConfig.entry = {
	main: path.join(__dirname, 'src', 'main.js'),
	files: path.join(__dirname, 'src', 'files.js'),
}

webpackConfig.output.publicPath = 'auto'

// style-loader otherwise ships complete CSS sources and base64 source maps
// inside the production JavaScript. Keep JS debugging maps as separate files.
if (webpackConfig.mode === 'production') {
	for (const rule of webpackConfig.module.rules) {
		if (!Array.isArray(rule.use)) continue
		rule.use = rule.use.map(loader => loader === 'css-loader'
			? { loader, options: { sourceMap: false } }
			: loader)
	}
}

// The app-wide theme is a Nextcloud stylesheet. Vue component styles stay
// with their component chunks, including dialogs opened after startup.
const appStyles = path.join(__dirname, 'src', 'styles')
const cssRule = webpackConfig.module.rules.find(rule => rule.test?.test('app.css'))
cssRule.exclude = appStyles
webpackConfig.module.rules.push({
	test: /\.css$/,
	include: appStyles,
	use: [MiniCssExtractPlugin.loader, { loader: 'css-loader', options: { sourceMap: false } }],
})
webpackConfig.plugins.push(new MiniCssExtractPlugin({ filename: '../css/cocalculator-[name].css' }))

if (!webpackConfig.module) webpackConfig.module = { rules: [] }
webpackConfig.module.rules.push({
	test: /\.m?js/,
	resolve: { fullySpecified: false },
})

module.exports = webpackConfig

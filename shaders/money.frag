#version 440

// omoney cell renderer. The whole screen is one quad; every fragment works
// out which terminal cell it is in, reads that cell's state (glyph index,
// palette slot, bold flag) from a tiny COLS x LINES texture and samples the
// matching glyph from a pre-rendered font atlas. The CPU only ever touches
// the cells that changed, exactly like ncurses updating a terminal.

layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;

layout(std140, binding = 0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    vec2 itemSize;        // quad size in item pixels
    vec2 cellSize;        // terminal cell size in the same units
    vec2 gridSize;        // COLS, LINES
    vec2 atlasSize;       // atlas canvas size in item pixels
    float atlasColumns;   // glyph slots per atlas row
    float atlasRows;      // rows per weight (regular, then bold below)
    float glyphCount;     // number of valid glyph indices
    mat4 paletteA;        // palette slots 0..3, one color per column
    mat4 paletteB;        // palette slots 4..7
};

layout(binding = 1) uniform sampler2D stateTex;
layout(binding = 2) uniform sampler2D atlasTex;

vec4 paletteColor(int slot) {
    if (slot == 0) return paletteA[0];
    if (slot == 1) return paletteA[1];
    if (slot == 2) return paletteA[2];
    if (slot == 3) return paletteA[3];
    if (slot == 4) return paletteB[0];
    if (slot == 5) return paletteB[1];
    if (slot == 6) return paletteB[2];
    return paletteB[3];
}

void main() {
    vec2 px = qt_TexCoord0 * itemSize;
    vec2 cell = floor(px / cellSize);

    if (cell.x < 0.0 || cell.y < 0.0 || cell.x >= gridSize.x || cell.y >= gridSize.y) {
        fragColor = vec4(0.0);
        return;
    }

    vec4 state = texture(stateTex, (cell + 0.5) / gridSize);
    float glyph = floor(state.r * 255.0 + 0.5);
    if (glyph >= glyphCount) {
        fragColor = vec4(0.0);
        return;
    }

    int slot = int(floor(state.g * 255.0 + 0.5));
    float bold = floor(state.b * 255.0 + 0.5) > 0.5 ? 1.0 : 0.0;

    float atlasRow = floor(glyph / atlasColumns);
    float atlasCol = glyph - atlasRow * atlasColumns;
    atlasRow += bold * atlasRows;

    vec2 local = px - cell * cellSize;
    vec2 atlasPx = vec2(atlasCol, atlasRow) * cellSize + local;
    float coverage = texture(atlasTex, atlasPx / atlasSize).a;

    vec4 color = paletteColor(slot);
    float alpha = color.a * coverage * qt_Opacity;
    fragColor = vec4(color.rgb * alpha, alpha);
}

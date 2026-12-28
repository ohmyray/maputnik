import { Service } from "cordis";
import type { Context } from "cordis";
import { getFieldSpec, getGroupName, styleSpec, updateRootSpec } from "@maputnik/core";
import type { FieldSpec, PropertyGroupName, SpriteInfo } from "@maputnik/core";

export interface SpecServiceConfig {
  /** 自定义样式规范（默认使用 style-spec 的 latest.json） */
  spec?: Record<string, any>;
}

/**
 * SpecService（`ctx.spec`）：提供样式规范查询，以及由外部（字体/图标元数据）动态注入的枚举值。
 */
export class SpecService extends Service<SpecServiceConfig> {
  spec: Record<string, any>;
  fonts: string[] = [];
  sprites: string[] = [];
  spriteCatalog: SpriteInfo[] = [];

  constructor(ctx: Context, config: SpecServiceConfig = {}) {
    super(ctx, "spec", true);
    this.config = config;
    this.spec = config.spec ?? styleSpec;
  }

  getFieldSpec(layerType: string, fieldName: string): FieldSpec {
    return getFieldSpec(this.spec, layerType, fieldName);
  }

  getGroupName(layerType: string, fieldName: string): PropertyGroupName {
    return getGroupName(this.spec, layerType, fieldName);
  }

  /** 注册字体列表，供 `text-font` 等属性的枚举使用。 */
  setFonts(fonts: string[]): void {
    this.fonts = fonts.slice();
    this.spec = updateRootSpec(this.spec, "glyphs", this.fonts);
    this.ctx.emit("spec/changed");
  }

  /** 注册图标（sprite）列表，供 `icon-image` / `*-pattern` 等属性使用。 */
  setSprites(sprites: string[]): void {
    this.sprites = sprites.slice();
    this.spriteCatalog = [];
    this.spec = updateRootSpec(this.spec, "sprite", this.sprites);
    this.ctx.emit("spec/changed");
  }

  /** 注册带预览信息的精灵目录（来自 sprite metadata），同时更新枚举值。 */
  setSpriteCatalog(catalog: SpriteInfo[]): void {
    this.spriteCatalog = catalog.map(sprite => ({ ...sprite }));
    this.sprites = this.spriteCatalog.map(sprite => sprite.id);
    this.spec = updateRootSpec(this.spec, "sprite", this.sprites);
    this.ctx.emit("spec/changed");
  }
}
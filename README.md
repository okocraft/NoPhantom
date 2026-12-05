# NoPhantom

ファントムのスポーンを権限で無効化する Paper プラグインです。

A Paper plugin that prevents phantoms from spawning by permission.

## 動作環境 / Requirements

- Java 25+
- Paper 1.21+ or its fork

## 権限 / Permissions

- `nophantom.denyspawn` - この権限を持つプレイヤーの周囲でファントムがスポーンしなくなります。
- `nophantom.denyspawn.multi` - この権限を持つプレイヤーの 50 ブロック以内では、他のプレイヤーに対してもファントムがスポーン/ターゲットできなくなります。

## ビルド / Build

```
./gradlew build
```

## ライセンス / License

[LICENSE](LICENSE)

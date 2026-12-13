# NoPhantom

ファントムのスポーンを権限で無効化する Paper プラグインです。

A Paper plugin that prevents phantoms from spawning by permission.

## 動作環境 / Requirements

- Java 25+
- Paper 1.21+ or its fork

## 権限 / Permissions

- `nophantom.denyspawn` - この権限を持つプレイヤーの周囲でファントムがスポーンしなくなります。
- `nophantom.denyspawn.multi` - この権限を持つプレイヤーが同じワールドにいて、X・Y・Z の各軸で 50 ブロック以内(一辺 100 ブロックの立方体の範囲)にいるプレイヤーに対して、ファントムがスポーン/ターゲットできなくなります。範囲は球ではなく立方体なので、水平の対角方向では最大約 86 ブロック離れていても対象になります。

## ビルド / Build

```
./gradlew build
```

## ライセンス / License

[LICENSE](LICENSE)

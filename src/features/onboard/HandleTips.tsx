// 排完自己的表之后的三句说明：怎么翻、怎么勾、怎么换天。

interface Props {
  onDone: () => void;
}

const TIPS = [
  ['翻卡', '「今天」页左右滑，一张一张过；点日期能看前后几天。'],
  ['勾状态', '每张卡下有三个键：完成、只做最低、跳过。'],
  ['改表', '要动时间或加块，去「计划」页；「更多」里能再打开这份说明。'],
];

export default function HandleTips({ onDone }: Props) {
  return (
    <div
      className="tips-mask"
      role="dialog"
      aria-modal="true"
      aria-label="上手说明"
      onClick={onDone}
    >
      <div className="tips-card" onClick={(e) => e.stopPropagation()}>
        <p className="tips-kicker">上手三步</p>
        <ol className="tips-list">
          {TIPS.map(([name, text]) => (
            <li key={name}>
              <b>{name}</b>
              <span>{text}</span>
            </li>
          ))}
        </ol>
        <button type="button" className="btn btn-primary tips-btn" onClick={onDone}>
          知道了
        </button>
      </div>
    </div>
  );
}

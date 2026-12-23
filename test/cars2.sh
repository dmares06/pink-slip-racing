# close-ups: front and rear of six cars per sheet. usage: cars2.sh "i i i" out [extra]
cd "$(dirname "$0")/.."; a=(); for i in $1; do a+=("test/cars.html?one=$i&a=.65$3" "k_${i}f" "test/cars.html?one=$i&a=2.5$3" "k_${i}b"); done; node test/shot.cjs "${a[@]}"

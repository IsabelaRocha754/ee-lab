const ids = ['v1', 'v2', 'r1', 'r2', 'r3'];

const inputs = {};
for (const id of ids) {
    inputs[id] = document.querySelector(`#${id}`);
}

// Ra || Rb
function parallel(a, b){
    return (a * b) / (a + b);
}

function solve({v1, v2, r1, r2, r3}) {
    //V1 alone (V2 shorted): R2||R3 forms a divider with R1
    const va1 = v1 * parallel(r2,r3) / (r1 + parallel(r2,r3));

    //V2 alone (V1 shorted): R1||R3 forms a divider with R2
    const va2 = v2 * parallel(r1,r3) / (r2 + parallel(r1,r3));

    const vaSum = va1 + va2;

    //direct nodal solution, to prove superposition works
    const vaNodal = (v1 / r1 + v2 / r2) / (1 / r1 + 1 / r2 + 1 / r3);

    return {
        va1, va2, vaSum, vaNodal,
        i31: va1 / r3,
        i32: va2 / r3,
        i3Sum: vaSum / r3,
        i3Nodal: vaNodal / r3,
    };
}

function readValues() {
    const values = {};
    for (const id of ids) {
        values[id] = Number(inputs[id].value);
    }
    return values;
}

function setText(id, number) {
    document.querySelector(`#${id}`).textContent = number.toFixed(3);
}

function update() {
    const values = readValues();

    // shows sliders values next to the labels
    for (const id of ids) {
        document.querySelector(`#${id}-value`).textContent = values[id];
    }

    const r = solve(values);

    setText('va1', r.va1);
    setText('va2', r.va2);
    setText('va-sum', r.vaSum);
    setText('va-nodal', r.vaNodal);

    setText('i31', r.i31);
    setText('i32', r.i32);
    setText('i3-sum', r.i3Sum);
    setText('i3-nodal', r.i3Nodal);
}

// re-run whenever any slider moves
for (const id of ids) {
    inputs[id].addEventListener('input', update);
}
update();

//expose for testing in the browser console
window.solve = solve;